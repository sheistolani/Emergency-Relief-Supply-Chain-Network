(define-constant ERR-INVALID-EVENT-TYPE u100)
(define-constant ERR-INVALID-ITEM-HASH u101)
(define-constant ERR-INVALID-GEO-COORDS u102)
(define-constant ERR-INVALID-DETAILS u103)
(define-constant ERR-UNAUTHORIZED-ACTOR u104)
(define-constant ERR-ITEM-NOT-FOUND u105)
(define-constant ERR-INVALID-TRANSITION u106)
(define-constant ERR-EVENT-NOT-FOUND u107)
(define-constant ERR-MAX-EVENTS-REACHED u108)
(define-constant ERR-INVALID-TIMESTAMP u109)
(define-constant ERR-ALREADY-LOGGED u110)
(define-constant ERR-INVALID-ACTOR u111)
(define-constant ERR-INVALID-QUERY-RANGE u112)
(define-constant ERR-INSUFFICIENT-PERMISSIONS u113)
(define-constant ERR-CONTRACT-NOT-INITIALIZED u114)
(define-constant ERR-INVALID-CONFIG u115)
(define-constant ERR-ORACLE-NOT-SET u116)
(define-constant ERR-INVALID-ORACLE-DATA u117)
(define-constant ERR-EMERGENCY-NOT-ACTIVE u118)
(define-constant ERR-INVALID-EMERGENCY-ID u119)
(define-constant ERR-ACTOR-NOT-REGISTERED u120)

(define-data-var contract-owner principal tx-sender)
(define-data-var next-event-id uint u0)
(define-data-var max-events-per-item uint u50)
(define-data-var oracle-principal principal tx-sender)
(define-data-var is-initialized bool false)

(define-map events uint
  {
    event-type: (string-ascii 20),
    item-hash: (buff 32),
    timestamp: uint,
    geo-lat: int,
    geo-long: int,
    actor: principal,
    details: (string-utf8 256),
    emergency-id: (optional uint)
  }
)

(define-map item-events (buff 32) (list 50 uint))
(define-map item-status (buff 32) (string-ascii 20))
(define-map registered-actors principal bool)
(define-map emergency-active uint bool)

;; Valid event types
(define-private (is-valid-event-type (event-type (string-ascii 20)))
  (or
    (is-eq event-type "create")
    (is-eq event-type "ship")
    (is-eq event-type "receive")
    (is-eq event-type "inspect")
    (is-eq event-type "distribute")
  )
)

;; VALID TRANSITIONS (non-recursive; fixes interdependent/recursive error)
;; "" -> create
;; create -> ship | inspect
;; ship -> receive | inspect
;; receive -> distribute | inspect
;; inspect -> ship | receive | distribute | inspect
;; distribute -> (terminal)
(define-private (is-valid-transition (current-status (string-ascii 20)) (new-type (string-ascii 20)))
  (if (is-eq current-status "")
      (is-eq new-type "create")
      (if (is-eq current-status "create")
          (or (is-eq new-type "ship") (is-eq new-type "inspect"))
          (if (is-eq current-status "ship")
              (or (is-eq new-type "receive") (is-eq new-type "inspect"))
              (if (is-eq current-status "receive")
                  (or (is-eq new-type "distribute") (is-eq new-type "inspect"))
                  (if (is-eq current-status "inspect")
                      (or
                        (is-eq new-type "ship")
                        (is-eq new-type "receive")
                        (is-eq new-type "distribute")
                        (is-eq new-type "inspect")
                      )
                      (if (is-eq current-status "distribute")
                          false
                          false
                      )
                  )
              )
          )
      )
  )
)

(define-private (validate-geo (lat int) (long int))
  (and
    (>= lat -90000000)
    (<= lat 90000000)
    (>= long -180000000)
    (<= long 180000000)
  )
)

(define-private (is-actor-authorized (actor principal))
  (default-to false (map-get? registered-actors actor))
)

(define-private (get-current-timestamp)
  block-height
)

(define-private (append-event-to-item (item-hash (buff 32)) (event-id uint))
  (let ((current-list (default-to (list) (map-get? item-events item-hash))))
    (if (< (len current-list) (var-get max-events-per-item))
        (begin
          (map-set item-events item-hash (unwrap-panic (as-max-len? (append current-list event-id) u50)))
          true
        )
        false
    )
  )
)

(define-public (initialize-contract (oracle principal))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-UNAUTHORIZED-ACTOR)
    ;; Ensure it hasn't been initialized yet
    (asserts! (not (var-get is-initialized)) ERR-CONTRACT-NOT-INITIALIZED)
    (var-set oracle-principal oracle)
    (var-set is-initialized true)
    (ok true)
  )
)

(define-public (register-actor (actor principal))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-UNAUTHORIZED-ACTOR)
    (map-set registered-actors actor true)
    (ok true)
  )
)

(define-public (activate-emergency (emergency-id uint))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-UNAUTHORIZED-ACTOR)
    (map-set emergency-active emergency-id true)
    (ok true)
  )
)

(define-public (deactivate-emergency (emergency-id uint))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-UNAUTHORIZED-ACTOR)
    (map-set emergency-active emergency-id false)
    (ok true)
  )
)

(define-public (log-event
  (event-type (string-ascii 20))
  (item-hash (buff 32))
  (geo-lat int)
  (geo-long int)
  (details (string-utf8 256))
  (emergency-id (optional uint))
)
  (let
    (
      (id (var-get next-event-id))
      (actor tx-sender)
      (timestamp (get-current-timestamp))
      (current-status (default-to "" (map-get? item-status item-hash)))
    )
    (asserts! (var-get is-initialized) ERR-CONTRACT-NOT-INITIALIZED)
    (asserts! (is-valid-event-type event-type) ERR-INVALID-EVENT-TYPE)
    (asserts! (> (len item-hash) u0) ERR-INVALID-ITEM-HASH)
    (asserts! (validate-geo geo-lat geo-long) ERR-INVALID-GEO-COORDS)
    (asserts! (<= (len details) u256) ERR-INVALID-DETAILS)
    (asserts! (is-actor-authorized actor) ERR-UNAUTHORIZED-ACTOR)
    (asserts! (is-valid-transition current-status event-type) ERR-INVALID-TRANSITION)
    (match emergency-id eid
      (asserts! (default-to false (map-get? emergency-active eid)) ERR-EMERGENCY-NOT-ACTIVE)
      true
    )
    (map-set events id
      {
        event-type: event-type,
        item-hash: item-hash,
        timestamp: timestamp,
        geo-lat: geo-lat,
        geo-long: geo-long,
        actor: actor,
        details: details,
        emergency-id: emergency-id
      }
    )
    (asserts! (append-event-to-item item-hash id) ERR-MAX-EVENTS-REACHED)
    (map-set item-status item-hash event-type)
    (var-set next-event-id (+ id u1))
    (ok id)
  )
)

(define-read-only (get-event (event-id uint))
  (map-get? events event-id)
)

(define-read-only (get-events-for-item (item-hash (buff 32)))
  (default-to (list) (map-get? item-events item-hash))
)

(define-read-only (get-item-status (item-hash (buff 32)))
  (default-to "" (map-get? item-status item-hash))
)

(define-read-only (get-next-event-id)
  (ok (var-get next-event-id))
)

(define-read-only (is-actor-registered (actor principal))
  (default-to false (map-get? registered-actors actor))
)

(define-read-only (is-emergency-active (emergency-id uint))
  (default-to false (map-get? emergency-active emergency-id))
)

(define-public (update-max-events-per-item (new-max uint))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-UNAUTHORIZED-ACTOR)
    (asserts! (> new-max u0) ERR-INVALID-CONFIG)
    (var-set max-events-per-item new-max)
    (ok true)
  )
)

(define-public (update-oracle (new-oracle principal))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-UNAUTHORIZED-ACTOR)
    (var-set oracle-principal new-oracle)
    (ok true)
  )
)

;; Helper for filtering by type (1-arg wrapper used with `filter`)
(define-private (event-has-type (event-id uint) (target-type (string-ascii 20)))
  (match (map-get? events event-id)
    event (is-eq (get event-type event) target-type)
    false
  )
)

(define-read-only (get-events-by-type (item-hash (buff 32)) (target-type (string-ascii 20)))
  ;; FIX: wrap the 2-arg predicate with a lambda so `filter` gets a single-arg function
  (filter (lambda (eid) (event-has-type eid target-type))
          (default-to (list) (map-get? item-events item-hash)))
)

(define-private (event-after-timestamp (event-id uint) (min-ts uint))
  (match (map-get? events event-id)
    event (> (get timestamp event) min-ts)
    false
  )
)

(define-read-only (get-events-after (item-hash (buff 32)) (min-ts uint))
  (filter (lambda (eid) (event-after-timestamp eid min-ts))
          (default-to (list) (map-get? item-events item-hash)))
)
