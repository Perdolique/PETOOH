(ns petooh
  (:import [java.io FileDescriptor FileOutputStream IOException InputStream OutputStream PrintStream]))

(defn- parse [^String source]
  (let [body (if (.startsWith source "\uFEFF") (subs source 1) source)
        tokens (re-seq #"Kudah|kudah|Kukarek|kukarek|Ko|kO|Kud|kud|[^ \t\r\n-]" body)]
    (loop [commands [] starts [] jumps {} [token & more] tokens]
      (case token
        nil (if (empty? starts)
              [commands jumps]
              (throw (ex-info "Missing kud" {})))
        "Kud" (recur (conj commands :Kud) (conj starts (count commands)) jumps more)
        "kud" (if-let [start (peek starts)]
                (let [end (count commands)]
                  (recur (conj commands :kud) (pop starts)
                         (assoc jumps start (inc end) end (inc start)) more))
                (throw (ex-info "Unexpected kud" {})))
        ("Ko" "kO" "Kudah" "kudah" "Kukarek" "kukarek")
        (recur (conj commands (keyword token)) starts jumps more)
        (throw (ex-info "Invalid command" {:token token}))))))

(def ^:private initial-state [0 (vec (repeat 65536 0)) 0])
(def ^:private stdout (FileOutputStream. FileDescriptor/out))

(defn- write-byte [^OutputStream output value]
  (.write output (int value))
  (if (instance? PrintStream output)
    (when (.checkError ^PrintStream output)
      (throw (IOException. "Cannot write the output byte")))
    (.flush output)))

(defn- stepper [source ^InputStream input ^OutputStream output]
  (let [[commands jumps] (parse source)]
    (fn [[pc cells pointer]]
      (let [value (cells pointer)
            next-pc (inc pc)]
        (case (get commands pc)
          nil nil
          :Ko [next-pc (assoc cells pointer (mod (inc value) 256)) pointer]
          :kO [next-pc (assoc cells pointer (mod (dec value) 256)) pointer]
          :Kudah (if (= (inc pointer) (count cells))
                   (throw (ex-info "Cannot move right of the last cell" {}))
                   [next-pc cells (inc pointer)])
          :kudah (if (zero? pointer)
                   (throw (ex-info "Cannot move left of the first cell" {}))
                   [next-pc cells (dec pointer)])
          :Kukarek (do (write-byte output value)
                       [next-pc cells pointer])
          :kukarek [next-pc (assoc cells pointer (max 0 (.read input))) pointer]
          :Kud [(if (zero? value) (jumps pc) next-pc) cells pointer]
          :kud [(if (zero? value) next-pc (jumps pc)) cells pointer])))))

(defn run-program
  ([source] (run-program source System/in))
  ([source input] (run-program source input stdout))
  ([source input output]
   (let [step (stepper source input output)]
     (loop [[_ cells pointer :as state] initial-state]
       (if-let [next-state (step state)]
         (recur next-state)
         {:cells cells :current-cell pointer})))))
