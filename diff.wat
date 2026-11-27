(module
  (memory (export "memory") 1536 16384)

  ;; search(a, alen, b, blen, prev, cur, trace, cap, out) -> d, or -1 when the trace does not fit.
  ;; a/b/prev/cur/trace are byte addresses; out receives [k, x].
  ;; Myers's greedy search exactly as makefun-diff 1.0.0 runs it: per diagonal the furthest x,
  ;; SENTINEL for a diagonal no path reaches, the deletion when a deletion and an insertion reach
  ;; the same point, and a snake over every line equal in both. The inner loop walks pointers
  ;; rather than re-deriving an index, and each step carries the two bounds it compares against.
  (func (export "search") (param $a i32) (param $alen i32) (param $b i32) (param $blen i32)
                          (param $prev i32) (param $cur i32) (param $trace i32) (param $cap i32)
                          (param $out i32) (result i32)
    (local $offset i32) (local $maxEdit i32) (local $size i32) (local $SENT i32)
    (local $x i32) (local $d i32) (local $k i32) (local $t i32)
    (local $row i32) (local $p i32) (local $rv i32) (local $av i32)
    (local $xm i32) (local $xm0 i32) (local $canR i32) (local $canA i32)
    (local $limit i32) (local $avLim i32) (local $del i32) (local $swp i32) (local $found i32)
    (local $pL i32) (local $pC i32) (local $pT i32) (local $pB i32)

    (local.set $SENT (i32.const 1073741823))
    (local.set $maxEdit (i32.add (local.get $alen) (local.get $blen)))
    (if (i32.eqz (local.get $maxEdit))
      (then
        (i32.store (local.get $out) (i32.const 0))
        (i32.store offset=4 (local.get $out) (i32.const 0))
        (return (i32.const 0))))
    (local.set $offset (i32.add (local.get $maxEdit) (i32.const 1)))
    (local.set $size (i32.add (i32.mul (local.get $maxEdit) (i32.const 2)) (i32.const 3)))

    ;; Both buffers start clear: the search reads one index past each end of the diagonals written
    ;; so far, and a stale entry there would read as a reachable path.
    (local.set $p (i32.const 0))
    (block $fillDone
      (loop $fill
        (br_if $fillDone (i32.ge_u (local.get $p) (local.get $size)))
        (i32.store (i32.add (local.get $prev) (i32.shl (local.get $p) (i32.const 2))) (local.get $SENT))
        (i32.store (i32.add (local.get $cur) (i32.shl (local.get $p) (i32.const 2))) (local.get $SENT))
        (local.set $p (i32.add (local.get $p) (i32.const 1)))
        (br $fill)))

    ;; The common prefix the caller kept is already off the front; here is diagonal 0's own snake.
    (local.set $x (i32.const 0))
    (block $preDone
      (loop $pre
        (br_if $preDone (i32.ge_u (local.get $x) (local.get $alen)))
        (br_if $preDone (i32.ge_u (local.get $x) (local.get $blen)))
        (br_if $preDone
          (i32.ne
            (i32.load (i32.add (local.get $a) (i32.shl (local.get $x) (i32.const 2))))
            (i32.load (i32.add (local.get $b) (i32.shl (local.get $x) (i32.const 2))))))
        (local.set $x (i32.add (local.get $x) (i32.const 1)))
        (br $pre)))
    (if (i32.and (i32.ge_u (local.get $x) (local.get $alen)) (i32.ge_u (local.get $x) (local.get $blen)))
      (then
        (i32.store (local.get $out) (i32.const 0))
        (i32.store offset=4 (local.get $out) (local.get $x))
        (return (i32.const 0))))
    (i32.store
      (i32.add (local.get $prev) (i32.shl (local.get $offset) (i32.const 2)))
      (i32.add (local.get $x) (i32.const 1)))

    (local.set $row (i32.const 0))
    (local.set $found (i32.const 0))
    (local.set $d (i32.const 1))
    (block $done
      (loop $dloop
        (local.set $row (i32.add (local.get $row) (local.get $d)))
        ;; One trace row of d + 1 entries must fit at $row.
        (if (i32.gt_s (i32.add (i32.add (local.get $row) (local.get $d)) (i32.const 1)) (local.get $cap))
          (then
            (local.set $found (i32.const -1))
            (br $done)))
        (local.set $pL (i32.add (local.get $prev) (i32.shl (i32.sub (i32.sub (local.get $offset) (local.get $d)) (i32.const 1)) (i32.const 2))))
        (local.set $pC (i32.add (local.get $cur) (i32.shl (i32.sub (local.get $offset) (local.get $d)) (i32.const 2))))
        (local.set $pT (i32.add (local.get $trace) (i32.shl (local.get $row) (i32.const 2))))
        (local.set $k (i32.sub (i32.const 0) (local.get $d)))
        (block $kdone
          (loop $kloop
            (local.set $rv (i32.load (local.get $pL)))
            (local.set $av (i32.load offset=8 (local.get $pL)))
            ;; canRemove: rv - 1 < alen    canAdd: av < blen + 2 + k
            (local.set $canR (i32.lt_u (i32.sub (local.get $rv) (i32.const 1)) (local.get $alen)))
            (local.set $avLim (i32.add (i32.add (local.get $blen) (i32.const 2)) (local.get $k)))
            (local.set $canA (i32.lt_u (local.get $av) (local.get $avLim)))
            (if (i32.or (local.get $canR) (local.get $canA))
              (then
                ;; The candidate further into the old text, the deletion when both reach one point.
                (if
                  (i32.and
                    (local.get $canR)
                    (i32.or
                      (i32.eqz (local.get $canA))
                      (i32.ge_s (local.get $rv) (i32.sub (local.get $av) (i32.const 1)))))
                  (then
                    (local.set $xm (local.get $rv))
                    (local.set $del (i32.const 1)))
                  (else
                    (local.set $xm (i32.sub (local.get $av) (i32.const 1)))
                    (local.set $del (i32.const 0))))
                (local.set $xm0 (local.get $xm))
                ;; The snake runs while xm < alen and xm - k < blen.
                (local.set $limit (i32.add (local.get $blen) (local.get $k)))
                (if (i32.ge_s (local.get $limit) (local.get $alen))
                  (then (local.set $limit (local.get $alen))))
                ;; b - k*4 wraps as i32; the sum with xm*4 is the byte address of B[xm - k].
                (local.set $pB (i32.sub (local.get $b) (i32.shl (local.get $k) (i32.const 2))))
                (block $snakeDone
                  (loop $snake
                    (br_if $snakeDone (i32.ge_s (local.get $xm) (local.get $limit)))
                    (br_if $snakeDone
                      (i32.ne
                        (i32.load (i32.add (local.get $a) (i32.shl (local.get $xm) (i32.const 2))))
                        (i32.load (i32.add (local.get $pB) (i32.shl (local.get $xm) (i32.const 2))))))
                    (local.set $xm (i32.add (local.get $xm) (i32.const 1)))
                    (br $snake)))
                (i32.store (local.get $pC) (i32.add (local.get $xm) (i32.const 1)))
                (i32.store
                  (local.get $pT)
                  (i32.add (i32.shl (local.get $xm0) (i32.const 1)) (local.get $del)))
                (if (i32.eq (local.get $xm) (local.get $alen))
                  (then
                    (if (i32.eq (i32.sub (local.get $xm) (local.get $k)) (local.get $blen))
                      (then
                        (i32.store (local.get $out) (local.get $k))
                        (i32.store offset=4 (local.get $out) (local.get $xm))
                        (local.set $found (local.get $d))
                        (br $kdone)
                      )
                    )
                  )
                )
              )
              (else
                (i32.store (local.get $pC) (local.get $SENT))
              )
            )
            (local.set $k (i32.add (local.get $k) (i32.const 2)))
            (local.set $pL (i32.add (local.get $pL) (i32.const 8)))
            (local.set $pC (i32.add (local.get $pC) (i32.const 8)))
            (local.set $pT (i32.add (local.get $pT) (i32.const 4)))
            (br_if $kloop (i32.le_s (local.get $k) (local.get $d)))))
        (if (local.get $found) (then (br $done)))
        (local.set $swp (local.get $prev))
        (local.set $prev (local.get $cur))
        (local.set $cur (local.get $swp))
        (local.set $d (i32.add (local.get $d) (i32.const 1)))
        (br_if $dloop (i32.le_s (local.get $d) (local.get $maxEdit)))))
    (local.get $found)))