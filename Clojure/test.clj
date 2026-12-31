(ns petooh-test
  (:require [clojure.java.io :as io]
            [clojure.java.process :as process]
            [clojure.string :as str]
            [clojure.test :refer [deftest is run-tests successful?]]
            [petooh :as petooh])
  (:import [java.nio.file Files]
           [java.util HexFormat]))

(defn run-program [source]
  (with-out-str (petooh/run-program source)))

(defn run-cli [^bytes source]
  (let [child (process/start (str (System/getProperty "java.home") "/bin/java")
                             "-Dfile.encoding=UTF-8" "-Dstdout.encoding=UTF-8"
                             "-cp" (System/getProperty "java.class.path")
                             "clojure.main" "clojure_petooh.clj")]
    (try
      (with-open [stdin (process/stdin child)]
        (.write stdin source))
      (when-not (.waitFor child 15 java.util.concurrent.TimeUnit/SECONDS)
        (throw (ex-info "Interpreter timed out" {})))
      {:exit (.exitValue child)
       :out (.readAllBytes (process/stdout child))
       :err (str/trim-newline (slurp (process/stderr child)))}
      (finally (.destroyForcibly child)))))

(deftest command-line
  (let [run #(update (run-cli (.getBytes % "UTF-8")) :out (fn [out] (String. out "UTF-8")))]
    (is (= {:exit 0 :out "PETOOH" :err ""} (run (slurp "../test.koko"))))
    (is (= {:exit 1 :out "" :err "Invalid command"} (run "K\no Kukarek")))))

(defn read-table [path pattern]
  (let [rows (mapv (fn [line]
                     (if-let [row (re-matches pattern line)]
                       (subvec row 1)
                       (throw (ex-info "Invalid row" {:path path :line line}))))
                   (str/split-lines (slurp path)))]
    (when (or (empty? rows) (not (apply distinct? (map first rows))))
      (throw (ex-info "Empty table or duplicate case" {:path path})))
    rows))

(defn check-case [known [name input standard]]
  (let [expected (get known name standard)
        source (io/file "../tests" (str name ".koko"))]
    (when (= (get known name) standard)
      (throw (ex-info "Remove stale deviation" {:name name})))
    ;; The CLI takes the program itself on stdin and has no separate data input.
    (when (and (not= input "-") (not (.isFile (io/file "../tests" input))))
      (throw (ex-info "Missing input file" {:name name :input input})))
    (let [{:keys [exit out err]} (run-cli (Files/readAllBytes (.toPath source)))
          status (cond
                   (and (zero? exit) (empty? err)) "ok"
                   (and (= exit 1) (#{"Missing kud" "Unexpected kud" "Invalid command"} err)) "syntax"
                   (and (= exit 1) (= err "Cannot move left of the first cell")) "runtime"
                   :else (throw (ex-info "CLI failed" {:name name :exit exit :error err})))
          actual (str status " " (if (zero? (alength out))
                                   "-"
                                   (.formatHex (.withUpperCase (HexFormat/of)) out)))]
      (println (str name ": expected " expected ", got " actual))
      (is (= expected actual) name)
      (cond
        (not= expected actual) :unexpected
        (= expected standard) :conforms
        :else :known))))

(deftest shared-programs
  (let [cases (read-table "../tests/cases.txt"
                          #"([\w/-]+) (-|[\w/-]+\.in) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))")
        file (io/file "deviations.txt")
        known (when (.exists file)
                (into {} (read-table file #"([\w/-]+) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))")))
        names (set (map first cases))]
    (doseq [name (keys known)]
      (is (contains? names name) (str "Unknown deviation: " name)))
    (let [counts (frequencies (map (partial check-case known) cases))]
      (when-let [report (System/getenv "PETOOH_REPORT")]
        (spit report (str (:conforms counts 0) " " (:known counts 0)
                          " 0 " (:unexpected counts 0) "\n"))))))

(deftest lines-without-commands
  (is (= "" (run-program "\n  \n---\n")))
  (is (= "A" (run-program (str "\nKoKoKoKoKoKoKoKo\n\n"
                               "Kud Kudah KoKoKoKoKoKoKoKo kudah kO kud\n"
                               "---\nKudah Ko Kukarek\n\n")))))

(deftest nested-loops
  (is (= "" (run-program "Kud Ko Kud Ko kud Kukarek kud")))
  (let [source (str "KoKo Kud Kudah KoKo Kud Kudah "
                    "KoKoKoKoKoKoKoKoKoKoKoKoKoKoKoKo "
                    "kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek")]
    (is (= "A" (run-program source)))))

(deftest deeply-nested-loops
  (let [source (str "Ko" (apply str (repeat 5000 "Kud"))
                    "kO" (apply str (repeat 5000 "kud")) "Kukarek")]
    (is (= "\u0000" (run-program source)))))

(deftest byte-cells
  (is (= "A" (run-program (str (apply str (repeat 321 "Ko")) "Kukarek"))))
  (is (= "ÿ" (run-program "kO Kukarek")))
  (is (= "" (run-program "Kudkud"))))

(deftest invalid-programs
  (doseq [source ["KudKo" "kud" "KoKuka" "kudah" "K-o"]]
    (is (thrown? clojure.lang.ExceptionInfo (run-program source)) source)))

(when-not (successful? (run-tests 'petooh-test))
  (System/exit 1))
