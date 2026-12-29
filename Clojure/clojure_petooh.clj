(require '[petooh :as petooh])

(try
  (petooh/run-program (slurp *in*))
  (catch clojure.lang.ExceptionInfo e
    (binding [*out* *err*]
      (println (.getMessage e)))
    (System/exit 1)))
