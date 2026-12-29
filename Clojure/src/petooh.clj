(ns petooh)

(defn- parse [source]
  (let [tokens (re-seq #"Kudah|kudah|Kukarek|Ko|kO|Kud|kud|[adehkKoOru]" source)]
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
        ("Ko" "kO" "Kudah" "kudah" "Kukarek")
        (recur (conj commands (keyword token)) starts jumps more)
        (throw (ex-info "Invalid command" {:token token}))))))

(defn run-program [source]
  (let [[commands jumps] (parse source)]
    (loop [pc 0 cells [0] pointer 0]
      (case (get commands pc)
        nil {:cells cells :current-cell pointer}
        :Ko (recur (inc pc) (update cells pointer #(mod (inc %) 256)) pointer)
        :kO (recur (inc pc) (update cells pointer #(mod (dec %) 256)) pointer)
        :Kudah (let [right (inc pointer)]
                 (recur (inc pc) (if (= right (count cells)) (conj cells 0) cells) right))
        :kudah (if (zero? pointer)
                 (throw (ex-info "Cannot move left of the first cell" {}))
                 (recur (inc pc) cells (dec pointer)))
        :Kukarek (do (print (char (cells pointer)))
                     (recur (inc pc) cells pointer))
        :Kud (recur (if (zero? (cells pointer)) (jumps pc) (inc pc)) cells pointer)
        :kud (recur (if (zero? (cells pointer)) (inc pc) (jumps pc)) cells pointer)))))
