(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u100))
(define-constant err-not-authorized (err u101))
(define-constant err-insufficient-balance (err u102))
(define-constant err-insufficient-liquidity (err u103))
(define-constant err-zero-amount (err u104))
(define-constant err-slippage-exceeded (err u105))
(define-constant err-pool-exists (err u106))
(define-constant err-pool-not-found (err u107))
(define-constant err-invalid-amount (err u108))

;; Fee configuration: 0.3% (3/1000)
(define-constant swap-fee-numerator u3)
(define-constant swap-fee-denominator u1000)

(define-constant min-liquidity u1000)

(define-data-var total-shares uint u0)
(define-data-var stx-reserve uint u0)
(define-data-var protocol-fees-collected uint u0)
(define-data-var total-transactions uint u0)

(define-map user-shares principal uint)
(define-map user-fees-earned principal uint)

(define-read-only (get-pool-info)
  {
    total-shares: (var-get total-shares),
    stx-reserve: (var-get stx-reserve),
    protocol-fees: (var-get protocol-fees-collected),
    total-txs: (var-get total-transactions)
  }
)

(define-read-only (get-user-shares (user principal))
  (default-to u0 (map-get? user-shares user))
)

(define-read-only (get-user-fees (user principal))
  (default-to u0 (map-get? user-fees-earned user))
)

(define-read-only (get-user-info (user principal))
  {
    shares: (get-user-shares user),
    fees-earned: (get-user-fees user),
    share-percentage: (if (> (var-get total-shares) u0)
      (/ (* (get-user-shares user) u10000) (var-get total-shares))
      u0
    )
  }
)

(define-read-only (calculate-share-value (shares uint))
  (let ((total (var-get total-shares)))
    (if (> total u0)
      (/ (* shares (var-get stx-reserve)) total)
      u0
    )
  )
)


(define-public (add-liquidity (amount uint))
  (let (
    (sender tx-sender)
    (current-total (var-get total-shares))
    (current-reserve (var-get stx-reserve))
    (shares-to-mint uint u0)
  )
    (asserts! (> amount u0) err-zero-amount)
    
    (if (is-eq current-total u0)
      (begin
        (asserts! (>= amount min-liquidity) err-invalid-amount)
        (set! shares-to-mint amount)
      )
      (set! shares-to-mint (/ (* amount current-total) current-reserve))
    )
    
    (try! (stx-transfer? amount sender (as-contract tx-sender)))
    
    (var-set stx-reserve (+ current-reserve amount))
    (var-set total-shares (+ current-total shares-to-mint))
    (var-set total-transactions (+ (var-get total-transactions) u1))
    
    (map-set user-shares sender (+ (get-user-shares sender) shares-to-mint))
    
    (ok {
      amount: amount,
      shares-minted: shares-to-mint,
      new-total-shares: (var-get total-shares)
    })
  )
)

(define-public (remove-liquidity (shares uint))
  (let (
    (sender tx-sender)
    (user-owned-shares (get-user-shares sender))
    (current-total (var-get total-shares))
    (current-reserve (var-get stx-reserve))
    (amount-to-return uint u0)
  )
    (asserts! (> shares u0) err-zero-amount)
    (asserts! (>= user-owned-shares shares) err-insufficient-balance)
    (asserts! (> current-total u0) err-insufficient-liquidity)
    
    (set! amount-to-return (/ (* shares current-reserve) current-total))
    (asserts! (> amount-to-return u0) err-invalid-amount)
    
    (map-set user-shares sender (- user-owned-shares shares))
    
    (var-set stx-reserve (- current-reserve amount-to-return))
    (var-set total-shares (- current-total shares))
    (var-set total-transactions (+ (var-get total-transactions) u1))
    
    (try! (as-contract (stx-transfer? amount-to-return tx-sender sender)))
    
    (ok {
      shares-burned: shares,
      amount-returned: amount-to-return,
      remaining-shares: (get-user-shares sender)
    })
  )
)

(define-public (swap-exact-stx-for-stx (amount-in uint) (min-amount-out uint))
  (let (
    (sender tx-sender)
    (reserve (var-get stx-reserve))
    (fee (/ (* amount-in swap-fee-numerator) swap-fee-denominator))
    (amount-in-after-fee (- amount-in fee))
    (amount-out (/ (* amount-in-after-fee reserve) (+ reserve amount-in-after-fee)))
  )
    (asserts! (> amount-in u0) err-zero-amount)
    (asserts! (> reserve u0) err-insufficient-liquidity)
    (asserts! (>= amount-out min-amount-out) err-slippage-exceeded)
    
    (try! (stx-transfer? amount-in sender (as-contract tx-sender)))
    
    (var-set stx-reserve (+ reserve fee))
    (var-set protocol-fees-collected (+ (var-get protocol-fees-collected) fee))
    (var-set total-transactions (+ (var-get total-transactions) u1))
    
    (try! (as-contract (stx-transfer? amount-out tx-sender sender)))
    
    
    (ok {
      amount-in: amount-in,
      amount-out: amount-out,
      fee: fee
    })
  )
)


(define-public (claim-protocol-fees)
  (let ((fees (var-get protocol-fees-collected)))
    (asserts! (is-eq tx-sender contract-owner) err-owner-only)
    (asserts! (> fees u0) err-zero-amount)
    
    (var-set protocol-fees-collected u0)
    (try! (as-contract (stx-transfer? fees tx-sender contract-owner)))
    
    (ok fees)
  )
)

