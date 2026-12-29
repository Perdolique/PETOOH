(ns petooh-test
  (:require [clojure.java.process :as process]
            [clojure.string :as str]
            [clojure.test :refer [deftest is run-tests successful?]]
            [petooh :as petooh]))

(defn run-program [source]
  (with-out-str (petooh/run-program source)))

(defn run-cli [source]
  (let [child (process/start (str (System/getProperty "java.home") "/bin/java")
                             "-cp" (System/getProperty "java.class.path")
                             "clojure.main" "clojure_petooh.clj")]
    (try
      (spit (process/stdin child) source)
      (when-not (.waitFor child 15 java.util.concurrent.TimeUnit/SECONDS)
        (throw (ex-info "Interpreter timed out" {})))
      {:exit (.exitValue child)
       :out (slurp (process/stdout child))
       :err (str/trim-newline (slurp (process/stderr child)))}
      (finally (.destroyForcibly child)))))

(deftest command-line
  (is (= {:exit 0 :out "PETOOH" :err ""} (run-cli (slurp "../test.koko"))))
  (is (= {:exit 1 :out "" :err "Invalid command"} (run-cli "K\no Kukarek"))))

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
