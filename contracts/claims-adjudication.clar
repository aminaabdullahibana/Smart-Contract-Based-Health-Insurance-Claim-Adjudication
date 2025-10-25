;; Claims Adjudication Contract
;; This contract implements automated claim evaluation logic, approval/denial decisions,
;; and payment processing based on policy terms and claim details.

;; Error codes
(define-constant ERR-NOT-AUTHORIZED (err u400))
(define-constant ERR-CLAIM-NOT-FOUND (err u401))
(define-constant ERR-POLICY-NOT-FOUND (err u402))
(define-constant ERR-INVALID-AMOUNT (err u403))
(define-constant ERR-INSUFFICIENT-COVERAGE (err u404))
(define-constant ERR-CLAIM-ALREADY-ADJUDICATED (err u405))
(define-constant ERR-POLICY-INACTIVE (err u406))

;; Constants
(define-constant CONTRACT-OWNER tx-sender)

;; Adjudication decision enumeration
(define-constant DECISION-APPROVE u1)
(define-constant DECISION-DENY u2)
(define-constant DECISION-PARTIAL u3)
(define-constant DECISION-NEEDS-REVIEW u4)

;; Denial reason codes
(define-constant REASON-EXCEEDS-COVERAGE u1)
(define-constant REASON-POLICY-INACTIVE u2)
(define-constant REASON-INCOMPLETE-DOCUMENTATION u3)
(define-constant REASON-OUT-OF-NETWORK u4)
(define-constant REASON-DUPLICATE-CLAIM u5)

;; Data maps
;; Adjudication decisions storage
(define-map adjudication-decisions
  { claim-id: uint }
  {
    decision: uint,
    approved-amount: uint,
    denial-reason: uint,
    adjudication-block: uint,
    adjudicated-by: principal,
    notes: (string-ascii 256)
  }
)

;; Payment records
(define-map claim-payments
  { claim-id: uint }
  {
    payment-amount: uint,
    payment-block: uint,
    recipient: principal
  }
)

;; Read-only functions

;; Get adjudication decision
(define-read-only (get-adjudication-decision (claim-id uint))
  (map-get? adjudication-decisions { claim-id: claim-id })
)

;; Get payment record
(define-read-only (get-claim-payment (claim-id uint))
  (map-get? claim-payments { claim-id: claim-id })
)

;; Check if claim has been adjudicated
(define-read-only (is-claim-adjudicated (claim-id uint))
  (is-some (get-adjudication-decision claim-id))
)

;; Public functions

;; Adjudicate a claim
;; @param claim-id: The ID of the claim to adjudicate
;; @param policy-coverage: The coverage amount from the policy
;; @param policy-deductible: The deductible amount from the policy
;; @param claim-amount: The claimed amount
;; @param is-policy-active: Whether the policy is active
;; @param is-provider-in-network: Whether provider is in network
(define-public (adjudicate-claim
    (claim-id uint)
    (policy-coverage uint)
    (policy-deductible uint)
    (claim-amount uint)
    (is-policy-active bool)
    (is-provider-in-network bool)
  )
  (let
    (
      (current-block stacks-block-height)
      (eligible-amount (if (> claim-amount policy-deductible)
                          (- claim-amount policy-deductible)
                          u0))
      (coverage-check (>= policy-coverage eligible-amount))
    )
    ;; Only contract owner can adjudicate
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    
    ;; Check if already adjudicated
    (asserts! (not (is-claim-adjudicated claim-id)) ERR-CLAIM-ALREADY-ADJUDICATED)
    
    ;; Evaluate claim and make decision
    (if (not is-policy-active)
      ;; Deny if policy inactive
      (begin
        (map-set adjudication-decisions
          { claim-id: claim-id }
          {
            decision: DECISION-DENY,
            approved-amount: u0,
            denial-reason: REASON-POLICY-INACTIVE,
            adjudication-block: current-block,
            adjudicated-by: tx-sender,
            notes: "Policy is inactive"
          }
        )
        (ok DECISION-DENY)
      )
      ;; Check coverage
      (if (not coverage-check)
        ;; Deny if exceeds coverage
        (begin
          (map-set adjudication-decisions
            { claim-id: claim-id }
            {
              decision: DECISION-DENY,
              approved-amount: u0,
              denial-reason: REASON-EXCEEDS-COVERAGE,
              adjudication-block: current-block,
              adjudicated-by: tx-sender,
              notes: "Claim amount exceeds coverage"
            }
          )
          (ok DECISION-DENY)
        )
        ;; Approve or partial approve
        (if (not is-provider-in-network)
          ;; Partial approval for out-of-network
          (let
            (
              (out-of-network-rate u80) ;; 80% coverage for out-of-network
              (approved-amt (/ (* eligible-amount out-of-network-rate) u100))
            )
            (map-set adjudication-decisions
              { claim-id: claim-id }
              {
                decision: DECISION-PARTIAL,
                approved-amount: approved-amt,
                denial-reason: REASON-OUT-OF-NETWORK,
                adjudication-block: current-block,
                adjudicated-by: tx-sender,
                notes: "Partial approval - out of network provider"
              }
            )
            (ok DECISION-PARTIAL)
          )
          ;; Full approval
          (begin
            (map-set adjudication-decisions
              { claim-id: claim-id }
              {
                decision: DECISION-APPROVE,
                approved-amount: eligible-amount,
                denial-reason: u0,
                adjudication-block: current-block,
                adjudicated-by: tx-sender,
                notes: "Claim approved"
              }
            )
            (ok DECISION-APPROVE)
          )
        )
      )
    )
  )
)

;; Process payment for approved claim
;; @param claim-id: The ID of the claim to process payment for
;; @param recipient: The recipient of the payment
(define-public (process-payment
    (claim-id uint)
    (recipient principal)
  )
  (let
    (
      (adjudication (unwrap! (get-adjudication-decision claim-id) ERR-CLAIM-NOT-FOUND))
      (approved-amount (get approved-amount adjudication))
      (decision (get decision adjudication))
      (current-block stacks-block-height)
    )
    ;; Only contract owner can process payments
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    
    ;; Validate claim was approved (full or partial)
    (asserts! 
      (or 
        (is-eq decision DECISION-APPROVE)
        (is-eq decision DECISION-PARTIAL)
      )
      ERR-INVALID-AMOUNT
    )
    
    ;; Validate approved amount is greater than zero
    (asserts! (> approved-amount u0) ERR-INVALID-AMOUNT)
    
    ;; Record payment
    (map-set claim-payments
      { claim-id: claim-id }
      {
        payment-amount: approved-amount,
        payment-block: current-block,
        recipient: recipient
      }
    )
    
    (ok approved-amount)
  )
)

;; title: claims-adjudication
;; version:
;; summary:
;; description:

;; traits
;;

;; token definitions
;;

;; constants
;;

;; data vars
;;

;; data maps
;;

;; public functions
;;

;; read only functions
;;

;; private functions
;;

