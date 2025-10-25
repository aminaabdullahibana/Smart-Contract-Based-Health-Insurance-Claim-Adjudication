;; Claims Management Contract
;; This contract handles insurance claim submissions, tracking, and documentation.
;; It manages the complete lifecycle of claims from submission to resolution.

;; Error codes
(define-constant ERR-NOT-AUTHORIZED (err u200))
(define-constant ERR-CLAIM-NOT-FOUND (err u201))
(define-constant ERR-INVALID-CLAIM-AMOUNT (err u202))
(define-constant ERR-INVALID-POLICY (err u203))
(define-constant ERR-CLAIM-ALREADY-PROCESSED (err u204))
(define-constant ERR-INVALID-STATUS (err u205))
(define-constant ERR-INVALID-PROVIDER (err u206))
(define-constant ERR-DOCUMENTATION-REQUIRED (err u207))

;; Constants
(define-constant CONTRACT-OWNER tx-sender)
(define-constant MINIMUM-CLAIM-AMOUNT u1000) ;; Minimum claim: 1,000 micro-STX
(define-constant MAXIMUM-DOCUMENTATION-LENGTH u256) ;; Max documentation hash length

;; Data variables
(define-data-var claim-id-nonce uint u0)

;; Claim status enumeration
(define-constant STATUS-SUBMITTED u1)
(define-constant STATUS-UNDER-REVIEW u2)
(define-constant STATUS-APPROVED u3)
(define-constant STATUS-DENIED u4)
(define-constant STATUS-PAID u5)
(define-constant STATUS-APPEALED u6)

;; Data maps
;; Main claim storage
(define-map claims
  { claim-id: uint }
  {
    claimant: principal,
    policy-id: uint,
    provider-id: uint,
    claim-amount: uint,
    diagnosis-code: (string-ascii 50),
    treatment-date: uint,
    submission-block: uint,
    status: uint,
    status-updated-block: uint,
    documentation-hash: (string-ascii 256),
    notes: (string-ascii 256)
  }
)

;; Maps claimant to their claim IDs
(define-map claimant-claims
  { claimant: principal }
  { claim-ids: (list 20 uint) }
)

;; Maps policy to associated claims
(define-map policy-claims
  { policy-id: uint }
  { claim-ids: (list 20 uint) }
)

;; Maps provider to claims they've submitted
(define-map provider-claims
  { provider-id: uint }
  { claim-ids: (list 50 uint) }
)

;; Claim status history for audit trail
(define-map claim-status-history
  { claim-id: uint, history-index: uint }
  {
    previous-status: uint,
    new-status: uint,
    changed-by: principal,
    changed-at-block: uint,
    reason: (string-ascii 256)
  }
)

;; Read-only functions

;; Get claim details by claim ID
(define-read-only (get-claim (claim-id uint))
  (map-get? claims { claim-id: claim-id })
)

;; Get all claim IDs for a claimant
(define-read-only (get-claimant-claims (claimant principal))
  (default-to 
    { claim-ids: (list) }
    (map-get? claimant-claims { claimant: claimant })
  )
)

;; Get all claim IDs for a policy
(define-read-only (get-policy-claims (policy-id uint))
  (default-to 
    { claim-ids: (list) }
    (map-get? policy-claims { policy-id: policy-id })
  )
)

;; Get all claim IDs for a provider
(define-read-only (get-provider-claims (provider-id uint))
  (default-to 
    { claim-ids: (list) }
    (map-get? provider-claims { provider-id: provider-id })
  )
)

;; Get claim status history entry
(define-read-only (get-claim-status-history (claim-id uint) (history-index uint))
  (map-get? claim-status-history { claim-id: claim-id, history-index: history-index })
)

;; Get current claim ID nonce
(define-read-only (get-claim-id-nonce)
  (ok (var-get claim-id-nonce))
)

;; Check if claim is in a final state
(define-read-only (is-claim-final (claim-id uint))
  (match (get-claim claim-id)
    claim-data
      (let
        (
          (current-status (get status claim-data))
        )
        ;; Only PAID is truly final; DENIED can be appealed
        (is-eq current-status STATUS-PAID)
      )
    false
  )
)

;; Public functions

;; Submit a new insurance claim
;; @param policy-id: The policy ID associated with the claim
;; @param provider-id: The healthcare provider ID
;; @param claim-amount: The claimed amount
;; @param diagnosis-code: Medical diagnosis code
;; @param treatment-date: Block height when treatment occurred
;; @param documentation-hash: Hash of supporting documentation (IPFS/Arweave)
;; @param notes: Additional notes about the claim
(define-public (submit-claim 
    (policy-id uint)
    (provider-id uint)
    (claim-amount uint)
    (diagnosis-code (string-ascii 50))
    (treatment-date uint)
    (documentation-hash (string-ascii 256))
    (notes (string-ascii 256))
  )
  (let
    (
      (new-claim-id (+ (var-get claim-id-nonce) u1))
      (claimant tx-sender)
      (current-block stacks-block-height)
    )
    ;; Validate inputs
    (asserts! (>= claim-amount MINIMUM-CLAIM-AMOUNT) ERR-INVALID-CLAIM-AMOUNT)
    (asserts! (> (len documentation-hash) u0) ERR-DOCUMENTATION-REQUIRED)
    
    ;; Create the claim
    (map-set claims
      { claim-id: new-claim-id }
      {
        claimant: claimant,
        policy-id: policy-id,
        provider-id: provider-id,
        claim-amount: claim-amount,
        diagnosis-code: diagnosis-code,
        treatment-date: treatment-date,
        submission-block: current-block,
        status: STATUS-SUBMITTED,
        status-updated-block: current-block,
        documentation-hash: documentation-hash,
        notes: notes
      }
    )
    
    ;; Update claimant-claims map
    (match (map-get? claimant-claims { claimant: claimant })
      existing-data
        (map-set claimant-claims
          { claimant: claimant }
          { claim-ids: (unwrap-panic (as-max-len? (append (get claim-ids existing-data) new-claim-id) u20)) }
        )
      (map-set claimant-claims
        { claimant: claimant }
        { claim-ids: (list new-claim-id) }
      )
    )
    
    ;; Update policy-claims map
    (match (map-get? policy-claims { policy-id: policy-id })
      existing-data
        (map-set policy-claims
          { policy-id: policy-id }
          { claim-ids: (unwrap-panic (as-max-len? (append (get claim-ids existing-data) new-claim-id) u20)) }
        )
      (map-set policy-claims
        { policy-id: policy-id }
        { claim-ids: (list new-claim-id) }
      )
    )
    
    ;; Update provider-claims map
    (match (map-get? provider-claims { provider-id: provider-id })
      existing-data
        (map-set provider-claims
          { provider-id: provider-id }
          { claim-ids: (unwrap-panic (as-max-len? (append (get claim-ids existing-data) new-claim-id) u50)) }
        )
      (map-set provider-claims
        { provider-id: provider-id }
        { claim-ids: (list new-claim-id) }
      )
    )
    
    ;; Increment claim ID nonce
    (var-set claim-id-nonce new-claim-id)
    
    (ok new-claim-id)
  )
)

;; Update claim status
;; @param claim-id: The ID of the claim to update
;; @param new-status: The new status value
;; @param reason: Reason for status change
(define-public (update-claim-status 
    (claim-id uint) 
    (new-status uint)
    (reason (string-ascii 256))
  )
  (let
    (
      (claim-data (unwrap! (get-claim claim-id) ERR-CLAIM-NOT-FOUND))
      (current-status (get status claim-data))
      (current-block stacks-block-height)
    )
    ;; Only contract owner or claimant can update status
    (asserts! 
      (or 
        (is-eq tx-sender CONTRACT-OWNER)
        (is-eq tx-sender (get claimant claim-data))
      )
      ERR-NOT-AUTHORIZED
    )
    
    ;; Cannot update if claim is already in final state
    (asserts! (not (is-claim-final claim-id)) ERR-CLAIM-ALREADY-PROCESSED)
    
    ;; Validate new status is valid
    (asserts! 
      (or 
        (is-eq new-status STATUS-SUBMITTED)
        (is-eq new-status STATUS-UNDER-REVIEW)
        (is-eq new-status STATUS-APPROVED)
        (is-eq new-status STATUS-DENIED)
        (is-eq new-status STATUS-PAID)
        (is-eq new-status STATUS-APPEALED)
      )
      ERR-INVALID-STATUS
    )
    
    ;; Record status change in history
    (map-set claim-status-history
      { claim-id: claim-id, history-index: u0 }
      {
        previous-status: current-status,
        new-status: new-status,
        changed-by: tx-sender,
        changed-at-block: current-block,
        reason: reason
      }
    )
    
    ;; Update claim status
    (map-set claims
      { claim-id: claim-id }
      (merge claim-data {
        status: new-status,
        status-updated-block: current-block
      })
    )
    
    (ok true)
  )
)

;; Update claim documentation
;; @param claim-id: The ID of the claim to update
;; @param new-documentation-hash: New documentation hash
(define-public (update-claim-documentation 
    (claim-id uint) 
    (new-documentation-hash (string-ascii 256))
  )
  (let
    (
      (claim-data (unwrap! (get-claim claim-id) ERR-CLAIM-NOT-FOUND))
    )
    ;; Only claimant can update documentation
    (asserts! (is-eq tx-sender (get claimant claim-data)) ERR-NOT-AUTHORIZED)
    
    ;; Cannot update if claim is already in final state
    (asserts! (not (is-claim-final claim-id)) ERR-CLAIM-ALREADY-PROCESSED)
    
    ;; Validate documentation hash
    (asserts! (> (len new-documentation-hash) u0) ERR-DOCUMENTATION-REQUIRED)
    
    ;; Update documentation
    (map-set claims
      { claim-id: claim-id }
      (merge claim-data {
        documentation-hash: new-documentation-hash
      })
    )
    
    (ok true)
  )
)

;; Add notes to a claim
;; @param claim-id: The ID of the claim to update
;; @param additional-notes: Additional notes to add
(define-public (add-claim-notes 
    (claim-id uint) 
    (additional-notes (string-ascii 256))
  )
  (let
    (
      (claim-data (unwrap! (get-claim claim-id) ERR-CLAIM-NOT-FOUND))
    )
    ;; Only claimant or contract owner can add notes
    (asserts! 
      (or 
        (is-eq tx-sender (get claimant claim-data))
        (is-eq tx-sender CONTRACT-OWNER)
      )
      ERR-NOT-AUTHORIZED
    )
    
    ;; Update notes
    (map-set claims
      { claim-id: claim-id }
      (merge claim-data {
        notes: additional-notes
      })
    )
    
    (ok true)
  )
)

;; Appeal a denied claim
;; @param claim-id: The ID of the claim to appeal
;; @param appeal-reason: Reason for the appeal
(define-public (appeal-claim 
    (claim-id uint) 
    (appeal-reason (string-ascii 256))
  )
  (let
    (
      (claim-data (unwrap! (get-claim claim-id) ERR-CLAIM-NOT-FOUND))
      (current-status (get status claim-data))
    )
    ;; Only claimant can appeal
    (asserts! (is-eq tx-sender (get claimant claim-data)) ERR-NOT-AUTHORIZED)
    
    ;; Can only appeal denied claims
    (asserts! (is-eq current-status STATUS-DENIED) ERR-INVALID-STATUS)
    
    ;; Update status to appealed
    (try! (update-claim-status claim-id STATUS-APPEALED appeal-reason))
    
    (ok true)
  )
)

;; title: claims-management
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

