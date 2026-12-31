(ns petooh-test
  (:require [clojure.java.io :as io]
            [clojure.java.process :as process]
            [clojure.string :as str]
            [clojure.test :refer [deftest is run-tests successful?]]
            [petooh :as petooh])
  (:import [java.io BufferedOutputStream ByteArrayInputStream ByteArrayOutputStream
            File IOException InputStream OutputStream PrintStream]
           [java.nio.file Files]
           [java.util HexFormat]))

(defn run-program [source]
  (let [out (ByteArrayOutputStream.)]
    (petooh/run-program source (InputStream/nullInputStream) out)
    (mapv #(bit-and % 255) (.toByteArray out))))

(defn run-cli [input & args]
  (let [out (File/createTempFile "petooh" ".out")
        err (File/createTempFile "petooh" ".err")]
    (try
      (let [options (cond-> {:out (process/to-file out) :err (process/to-file err)}
                      input (assoc :in (process/from-file input)))
            child (apply process/start options
                         (str (System/getProperty "java.home") "/bin/java")
                         "-cp" (System/getProperty "java.class.path")
                         "clojure.main" "clojure_petooh.clj" args)]
        (.close (.getOutputStream child))
        (when-not (.waitFor child 15 java.util.concurrent.TimeUnit/SECONDS)
          (.waitFor (.destroyForcibly child))
          (throw (ex-info "Interpreter timed out" {})))
        {:exit (.exitValue child)
         :out (.formatHex (.withUpperCase (HexFormat/of)) (Files/readAllBytes (.toPath out)))
         :err (str/trim-newline (slurp err))})
      (finally
        (io/delete-file out)
        (io/delete-file err)))))

(deftest command-line
  (is (= {:exit 0 :out "5045544F4F48" :err ""} (run-cli "../test.koko")))
  (let [invalid (File/createTempFile "petooh" ".koko")]
    (try
      (spit invalid "K\no Kukarek")
      (is (= {:exit 1 :out "" :err "Invalid command"} (run-cli invalid)))
      (finally (io/delete-file invalid))))
  (is (= {:exit 0 :out "00000001" :err ""} (run-cli "../tests/io/repeated-eof.koko")))
  (is (= {:exit 1 :out "" :err "Invalid UTF-8"} (run-cli "../tests/syntax/invalid-utf8.koko")))
  (is (= {:exit 1 :out "" :err "Cannot read the program"} (run-cli nil "missing.koko")))
  (is (= {:exit 1 :out "" :err "Usage: clojure -M clojure_petooh.clj [file.koko]"}
         (run-cli nil "hen.koko" "chick.koko"))))

(defn read-cases []
  (let [path "../tests/cases.txt"
        pattern #"([\w-]+(?:/[\w-]+)*) (-|[\w-]+(?:/[\w-]+)*\.in) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))"
        rows (mapv (fn [line]
                     (if-let [row (re-matches pattern line)]
                       (subvec row 1)
                       (throw (ex-info "Invalid row" {:path path :line line}))))
                   (Files/readAllLines (.toPath (io/file path))))]
    (when (or (empty? rows) (not (apply distinct? (map first rows))))
      (throw (ex-info "Empty table or duplicate case" {:path path})))
    rows))

(defn check-case [[name input expected]]
  (let [source (str "../tests/" name ".koko")
        data (when-not (= input "-") (io/file "../tests" input))
        {:keys [exit out err]} (run-cli data source)
        status (cond
                 (and (zero? exit) (empty? err)) "ok"
                 (and (= exit 1) (#{"Missing kud" "Unexpected kud" "Invalid command" "Invalid UTF-8"} err)) "syntax"
                 (and (= exit 1) (#{"Cannot move left of the first cell" "Cannot move right of the last cell"} err)) "runtime"
                 :else (throw (ex-info "CLI failed" {:name name :exit exit :error err})))
        actual (str status " " (if (empty? out) "-" out))]
    (println (str name ": expected " expected ", got " actual))
    (is (= expected actual) name)))

(deftest shared-programs
  (let [cases (read-cases)
        passed (count (filter check-case cases))]
    (when-let [report (System/getenv "PETOOH_REPORT")]
      (spit report (str passed " " (count cases) "\n")))))

(deftest lines-without-commands
  (is (= [] (run-program "\n  \n---\n")))
  (is (= [65] (run-program (str "\nKoKoKoKoKoKoKoKo\n\n"
                               "Kud Kudah KoKoKoKoKoKoKoKo kudah kO kud\n"
                               "---\nKudah Ko Kukarek\n\n")))))

(deftest nested-loops
  (is (= [] (run-program "Kud Ko Kud Ko kud Kukarek kud")))
  (let [source (str "KoKo Kud Kudah KoKo Kud Kudah "
                    "KoKoKoKoKoKoKoKoKoKoKoKoKoKoKoKo "
                    "kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek")]
    (is (= [65] (run-program source)))))

(deftest deeply-nested-loops
  (let [source (str "Ko" (apply str (repeat 5000 "Kud"))
                    "kO" (apply str (repeat 5000 "kud")) "Kukarek")]
    (is (= [0] (run-program source)))))

(deftest byte-cells
  (is (= [65] (run-program (str (apply str (repeat 321 "Ko")) "Kukarek"))))
  (is (= [255] (run-program "kO Kukarek")))
  (is (= [] (run-program "Kudkud"))))

(deftest non-zero-empty-loop
  (let [step (#'petooh/stepper "Ko Kudkud Kukarek"
                              (InputStream/nullInputStream) (OutputStream/nullOutputStream))]
    (is (= [0 1 2 2 2 2] (map first (take 6 (iterate step @#'petooh/initial-state)))))))

(deftest fresh-tape
  (let [hen (petooh/run-program "Kudah kO")
        chick (petooh/run-program "")]
    (is (= 1 (:current-cell hen)))
    (is (= 255 (get-in hen [:cells 1])))
    (is (zero? (:current-cell chick)))
    (is (= 65536 (count (:cells chick))))
    (is (every? zero? (:cells chick)))))

(deftest syntax-error-before-io
  (let [in (ByteArrayInputStream. (byte-array [75]))
        out (ByteArrayOutputStream.)]
    (is (thrown? clojure.lang.ExceptionInfo (petooh/run-program "kukarek Kukarek Kud" in out)))
    (is (= 1 (.available in)))
    (is (zero? (.size out)))))

(deftest failed-read-preserves-output
  (let [in (proxy [InputStream] [] (read [] (throw (IOException. "Broken feeder"))))
        out (ByteArrayOutputStream.)]
    (is (thrown? IOException (petooh/run-program "Kukarek kukarek Kukarek" in (BufferedOutputStream. out))))
    (is (= [0] (seq (.toByteArray out))))))

(deftest failed-write-stops-before-read
  (let [broken (proxy [OutputStream] [] (write [_] (throw (IOException. "Broken pipe"))))]
    (doseq [out [broken (PrintStream. broken)]]
      (let [in (ByteArrayInputStream. (byte-array [75]))]
        (is (thrown? IOException (petooh/run-program "Kukarek kukarek" in out)))
        (is (= 1 (.available in)))))))

(deftest invalid-programs
  (doseq [source ["KudKo" "kud" "KoKuka" "kudah" "K-o"]]
    (is (thrown? clojure.lang.ExceptionInfo (run-program source)) source)))

(when-not (successful? (run-tests 'petooh-test))
  (System/exit 1))
