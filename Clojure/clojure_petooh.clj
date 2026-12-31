(require '[petooh :as petooh])
(import '[java.io File IOException InputStream]
        '[java.nio ByteBuffer]
        '[java.nio.charset CharacterCodingException StandardCharsets]
        '[java.nio.file Files InvalidPathException])

(defn fail [message]
  (binding [*out* *err*]
    (println message))
  (System/exit 1))

(defn read-source [path]
  (try
    (if path
      (Files/readString (.toPath (File. path)))
      (str (.decode (.newDecoder StandardCharsets/UTF_8)
                    (ByteBuffer/wrap (.readAllBytes System/in)))))
    (catch CharacterCodingException _ (fail "Invalid UTF-8"))
    (catch InvalidPathException _ (fail "Cannot read the program"))
    (catch IOException _ (fail "Cannot read the program"))))

(when (> (count *command-line-args*) 1)
  (fail "Usage: clojure -M clojure_petooh.clj [file.koko]"))

(try
  (let [path (first *command-line-args*)
        input (if path System/in (InputStream/nullInputStream))]
    (petooh/run-program (read-source path) input))
  (catch clojure.lang.ExceptionInfo e (fail (.getMessage e)))
  (catch IOException _ (fail "Cannot read input or write output")))
