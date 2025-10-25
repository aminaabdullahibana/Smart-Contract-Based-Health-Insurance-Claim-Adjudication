;; Provider Registry Contract
;; This contract manages healthcare provider registration, verification, and authorization.
;; It maintains a registry of verified providers with credentials and network status.

;; Error codes
(define-constant ERR-NOT-AUTHORIZED (err u300))
(define-constant ERR-PROVIDER-NOT-FOUND (err u301))
(define-constant ERR-PROVIDER-ALREADY-EXISTS (err u302))
(define-constant ERR-INVALID-LICENSE (err u303))
(define-constant ERR-PROVIDER-NOT-ACTIVE (err u304))

;; Constants
(define-constant CONTRACT-OWNER tx-sender)

;; Data variables
(define-data-var provider-id-nonce uint u0)

;; Provider status enumeration
(define-constant STATUS-PENDING u1)
(define-constant STATUS-ACTIVE u2)
(define-constant STATUS-SUSPENDED u3)
(define-constant STATUS-REVOKED u4)

;; Data maps
;; Main provider storage
(define-map providers
  { provider-id: uint }
  {
    provider-principal: principal,
    provider-name: (string-ascii 100),
    license-number: (string-ascii 50),
    specialty: (string-ascii 50),
    registration-block: uint,
    status: uint,
    verification-date: uint,
    network-tier: uint
  }
)

;; Maps principal to provider ID
(define-map principal-to-provider
  { provider-principal: principal }
  { provider-id: uint }
)

;; Provider verification history
(define-map provider-verification-history
  { provider-id: uint, verification-index: uint }
  {
    verified-by: principal,
    verification-date: uint,
    notes: (string-ascii 256)
  }
)

;; Read-only functions

;; Get provider details by provider ID
(define-read-only (get-provider (provider-id uint))
  (map-get? providers { provider-id: provider-id })
)

;; Get provider ID by principal
(define-read-only (get-provider-id (provider-principal principal))
  (map-get? principal-to-provider { provider-principal: provider-principal })
)

;; Check if provider is active
(define-read-only (is-provider-active (provider-id uint))
  (match (get-provider provider-id)
    provider-data
      (is-eq (get status provider-data) STATUS-ACTIVE)
    false
  )
)

;; Get current provider ID nonce
(define-read-only (get-provider-id-nonce)
  (ok (var-get provider-id-nonce))
)

;; Public functions

;; Register a new provider
;; @param provider-name: Name of the healthcare provider
;; @param license-number: Professional license number
;; @param specialty: Medical specialty
;; @param network-tier: Network tier (1=preferred, 2=standard, 3=out-of-network)
(define-public (register-provider
    (provider-name (string-ascii 100))
    (license-number (string-ascii 50))
    (specialty (string-ascii 50))
    (network-tier uint)
  )
  (let
    (
      (new-provider-id (+ (var-get provider-id-nonce) u1))
      (provider-principal tx-sender)
      (current-block stacks-block-height)
    )
    ;; Check if provider already exists
    (asserts! (is-none (get-provider-id provider-principal)) ERR-PROVIDER-ALREADY-EXISTS)
    
    ;; Validate license number is provided
    (asserts! (> (len license-number) u0) ERR-INVALID-LICENSE)
    
    ;; Create the provider
    (map-set providers
      { provider-id: new-provider-id }
      {
        provider-principal: provider-principal,
        provider-name: provider-name,
        license-number: license-number,
        specialty: specialty,
        registration-block: current-block,
        status: STATUS-PENDING,
        verification-date: u0,
        network-tier: network-tier
      }
    )
    
    ;; Map principal to provider ID
    (map-set principal-to-provider
      { provider-principal: provider-principal }
      { provider-id: new-provider-id }
    )
    
    ;; Increment provider ID nonce
    (var-set provider-id-nonce new-provider-id)
    
    (ok new-provider-id)
  )
)

;; Verify and activate a provider (admin only)
;; @param provider-id: The ID of the provider to verify
;; @param notes: Verification notes
(define-public (verify-provider
    (provider-id uint)
    (notes (string-ascii 256))
  )
  (let
    (
      (provider-data (unwrap! (get-provider provider-id) ERR-PROVIDER-NOT-FOUND))
      (current-block stacks-block-height)
    )
    ;; Only contract owner can verify
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    
    ;; Record verification
    (map-set provider-verification-history
      { provider-id: provider-id, verification-index: u0 }
      {
        verified-by: tx-sender,
        verification-date: current-block,
        notes: notes
      }
    )
    
    ;; Update provider status to active
    (map-set providers
      { provider-id: provider-id }
      (merge provider-data {
        status: STATUS-ACTIVE,
        verification-date: current-block
      })
    )
    
    (ok true)
  )
)

;; Update provider status
;; @param provider-id: The ID of the provider to update
;; @param new-status: The new status value
(define-public (update-provider-status
    (provider-id uint)
    (new-status uint)
  )
  (let
    (
      (provider-data (unwrap! (get-provider provider-id) ERR-PROVIDER-NOT-FOUND))
    )
    ;; Only contract owner can update status
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    
    ;; Update provider status
    (map-set providers
      { provider-id: provider-id }
      (merge provider-data { status: new-status })
    )
    
    (ok true)
  )
)

;; Update provider network tier
;; @param provider-id: The ID of the provider to update
;; @param new-tier: The new network tier
(define-public (update-network-tier
    (provider-id uint)
    (new-tier uint)
  )
  (let
    (
      (provider-data (unwrap! (get-provider provider-id) ERR-PROVIDER-NOT-FOUND))
    )
    ;; Only contract owner can update network tier
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    
    ;; Update network tier
    (map-set providers
      { provider-id: provider-id }
      (merge provider-data { network-tier: new-tier })
    )
    
    (ok true)
  )
)

;; title: provider-registry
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

