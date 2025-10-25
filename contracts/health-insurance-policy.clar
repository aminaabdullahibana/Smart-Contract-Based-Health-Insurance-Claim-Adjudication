;; Health Insurance Policy Contract
;; This contract manages health insurance policies, including policy creation,
;; premium tracking, coverage details, and policy lifecycle management.

;; Error codes
(define-constant ERR-NOT-AUTHORIZED (err u100))
(define-constant ERR-POLICY-NOT-FOUND (err u101))
(define-constant ERR-POLICY-ALREADY-EXISTS (err u102))
(define-constant ERR-INVALID-COVERAGE-AMOUNT (err u103))
(define-constant ERR-INVALID-PREMIUM (err u104))
(define-constant ERR-POLICY-INACTIVE (err u105))
(define-constant ERR-INSUFFICIENT-PAYMENT (err u106))
(define-constant ERR-POLICY-EXPIRED (err u107))
(define-constant ERR-INVALID-DEDUCTIBLE (err u108))

;; Constants
(define-constant CONTRACT-OWNER tx-sender)
(define-constant MINIMUM-COVERAGE-AMOUNT u100000) ;; Minimum coverage: 100,000 micro-STX
(define-constant MINIMUM-PREMIUM u1000) ;; Minimum premium: 1,000 micro-STX
(define-constant POLICY-DURATION-BLOCKS u52560) ;; Approximately 1 year in blocks

;; Data variables
(define-data-var policy-id-nonce uint u0)

;; Policy status enumeration
(define-constant STATUS-ACTIVE u1)
(define-constant STATUS-INACTIVE u2)
(define-constant STATUS-EXPIRED u3)
(define-constant STATUS-CANCELLED u4)

;; Data maps
;; Main policy storage
(define-map policies
  { policy-id: uint }
  {
    policyholder: principal,
    coverage-amount: uint,
    deductible: uint,
    monthly-premium: uint,
    status: uint,
    creation-block: uint,
    expiration-block: uint,
    last-premium-paid-block: uint,
    total-premiums-paid: uint,
    policy-type: (string-ascii 50)
  }
)

;; Maps policyholder to their policy IDs for easy lookup
(define-map policyholder-policies
  { policyholder: principal }
  { policy-ids: (list 10 uint) }
)

;; Premium payment history
(define-map premium-payments
  { policy-id: uint, payment-index: uint }
  {
    amount: uint,
    payment-block: uint,
    paid-by: principal
  }
)

;; Read-only functions

;; Get policy details by policy ID
(define-read-only (get-policy (policy-id uint))
  (map-get? policies { policy-id: policy-id })
)

;; Get all policy IDs for a policyholder
(define-read-only (get-policyholder-policies (policyholder principal))
  (default-to 
    { policy-ids: (list) }
    (map-get? policyholder-policies { policyholder: policyholder })
  )
)

;; Check if a policy is active (status check only)
(define-read-only (is-policy-active (policy-id uint))
  (match (get-policy policy-id)
    policy-data
      (is-eq (get status policy-data) STATUS-ACTIVE)
    false
  )
)

;; Get the current policy ID nonce
(define-read-only (get-policy-id-nonce)
  (ok (var-get policy-id-nonce))
)

;; Get policy expiration block for external validation
(define-read-only (get-policy-expiration (policy-id uint))
  (match (get-policy policy-id)
    policy-data
      (ok (get expiration-block policy-data))
    ERR-POLICY-NOT-FOUND
  )
)

;; Public functions

;; Create a new insurance policy
;; @param coverage-amount: The maximum coverage amount for the policy
;; @param deductible: The deductible amount before coverage applies
;; @param monthly-premium: The monthly premium amount
;; @param policy-type: Type of policy (e.g., "individual", "family", "group")
(define-public (create-policy 
    (coverage-amount uint) 
    (deductible uint) 
    (monthly-premium uint)
    (policy-type (string-ascii 50))
  )
  (let
    (
      (new-policy-id (+ (var-get policy-id-nonce) u1))
      (policyholder tx-sender)
      (current-block stacks-block-height)
      (expiration-block (+ current-block POLICY-DURATION-BLOCKS))
    )
    ;; Validate inputs
    (asserts! (>= coverage-amount MINIMUM-COVERAGE-AMOUNT) ERR-INVALID-COVERAGE-AMOUNT)
    (asserts! (>= monthly-premium MINIMUM-PREMIUM) ERR-INVALID-PREMIUM)
    (asserts! (<= deductible coverage-amount) ERR-INVALID-DEDUCTIBLE)
    
    ;; Create the policy
    (map-set policies
      { policy-id: new-policy-id }
      {
        policyholder: policyholder,
        coverage-amount: coverage-amount,
        deductible: deductible,
        monthly-premium: monthly-premium,
        status: STATUS-ACTIVE,
        creation-block: current-block,
        expiration-block: expiration-block,
        last-premium-paid-block: current-block,
        total-premiums-paid: u0,
        policy-type: policy-type
      }
    )
    
    ;; Update policyholder-policies map
    (match (map-get? policyholder-policies { policyholder: policyholder })
      existing-data
        (map-set policyholder-policies
          { policyholder: policyholder }
          { policy-ids: (unwrap-panic (as-max-len? (append (get policy-ids existing-data) new-policy-id) u10)) }
        )
      (map-set policyholder-policies
        { policyholder: policyholder }
        { policy-ids: (list new-policy-id) }
      )
    )
    
    ;; Increment policy ID nonce
    (var-set policy-id-nonce new-policy-id)
    
    (ok new-policy-id)
  )
)

;; Pay premium for a policy
;; @param policy-id: The ID of the policy to pay premium for
;; @param amount: The amount of premium to pay
(define-public (pay-premium (policy-id uint) (amount uint))
  (let
    (
      (policy-data (unwrap! (get-policy policy-id) ERR-POLICY-NOT-FOUND))
      (payment-index (get total-premiums-paid policy-data))
    )
    ;; Validate policy is active
    (asserts! (is-eq (get status policy-data) STATUS-ACTIVE) ERR-POLICY-INACTIVE)
    (asserts! (< stacks-block-height (get expiration-block policy-data)) ERR-POLICY-EXPIRED)
    
    ;; Validate payment amount
    (asserts! (>= amount (get monthly-premium policy-data)) ERR-INSUFFICIENT-PAYMENT)
    
    ;; Record payment
    (map-set premium-payments
      { policy-id: policy-id, payment-index: payment-index }
      {
        amount: amount,
        payment-block: stacks-block-height,
        paid-by: tx-sender
      }
    )
    
    ;; Update policy with payment information
    (map-set policies
      { policy-id: policy-id }
      (merge policy-data {
        last-premium-paid-block: stacks-block-height,
        total-premiums-paid: (+ (get total-premiums-paid policy-data) amount)
      })
    )
    
    (ok true)
  )
)

;; Update policy status
;; @param policy-id: The ID of the policy to update
;; @param new-status: The new status value
(define-public (update-policy-status (policy-id uint) (new-status uint))
  (let
    (
      (policy-data (unwrap! (get-policy policy-id) ERR-POLICY-NOT-FOUND))
    )
    ;; Only policyholder or contract owner can update status
    (asserts! 
      (or 
        (is-eq tx-sender (get policyholder policy-data))
        (is-eq tx-sender CONTRACT-OWNER)
      )
      ERR-NOT-AUTHORIZED
    )
    
    ;; Update policy status
    (map-set policies
      { policy-id: policy-id }
      (merge policy-data { status: new-status })
    )
    
    (ok true)
  )
)

;; Renew policy for another year
;; @param policy-id: The ID of the policy to renew
(define-public (renew-policy (policy-id uint))
  (let
    (
      (policy-data (unwrap! (get-policy policy-id) ERR-POLICY-NOT-FOUND))
      (new-expiration (+ stacks-block-height POLICY-DURATION-BLOCKS))
    )
    ;; Only policyholder can renew
    (asserts! (is-eq tx-sender (get policyholder policy-data)) ERR-NOT-AUTHORIZED)
    
    ;; Update expiration and set status to active
    (map-set policies
      { policy-id: policy-id }
      (merge policy-data {
        expiration-block: new-expiration,
        status: STATUS-ACTIVE
      })
    )
    
    (ok new-expiration)
  )
)

;; Update coverage amount (requires authorization)
;; @param policy-id: The ID of the policy to update
;; @param new-coverage-amount: The new coverage amount
(define-public (update-coverage-amount (policy-id uint) (new-coverage-amount uint))
  (let
    (
      (policy-data (unwrap! (get-policy policy-id) ERR-POLICY-NOT-FOUND))
    )
    ;; Only contract owner can update coverage
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    (asserts! (>= new-coverage-amount MINIMUM-COVERAGE-AMOUNT) ERR-INVALID-COVERAGE-AMOUNT)
    
    ;; Update coverage amount
    (map-set policies
      { policy-id: policy-id }
      (merge policy-data { coverage-amount: new-coverage-amount })
    )
    
    (ok true)
  )
)

;; title: health-insurance-policy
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

