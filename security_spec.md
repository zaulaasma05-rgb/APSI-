# WARKOP POINT Firestore Security Spec

## Data Invariants
1. All documents must pass strict schema validation (`hasAll`, `hasOnly`, field type checks, `.size()` bounds, and enum checks).
2. Document IDs must match `^[a-zA-Z0-9_\-]+$` (max 128 chars) to prevent path poisoning.
3. No unvalidated/arbitrary fields (ghost fields) are permitted on any create or update.
4. `list` queries are strictly bounded by `request.query.limit != null && request.query.limit <= 500` to prevent unbounded collection dumps.
5. Immutable order fields (`docId`, `id`, `trxId`, `createdAt`) cannot be altered after order creation.
6. Custom QRIS images are capped below 600 KB and must match `data:image/(png|jpeg|webp);base64,...`.

## Dirty Dozen Adversarial Payloads (Must be Denied)
1. Shadow/ghost field injection (`isAdmin: true`) on `menus/{id}` create/update.
2. Oversized `menu.name` (> 120 chars) or negative `price` (`-5000`) on `menus/{id}`.
3. Invalid `menuId` path variable (`../evil` or 200-char ID).
4. Invalid `category` or `station` enum on `menus/{id}`.
5. Unbounded `list` query on `orders` without `.limit(...)` or with `limit(10000)`.
6. Tampering immutable `orders/{id}.createdAt` or `trxId` during status update.
7. Ghost field injection during `orders/{id}` update.
8. Empty `items` list or > 50 items on `orders/{id}`.
9. Rating outside `1..5` or oversized comment (> 500 chars) on `feedbacks/{id}`.
10. Arbitrary URL or script string (`javascript:alert(1)`) in `settings/qris.customQrisImage`.
11. Unrecognized collection path `/secrets/keys` (caught by global deny-all rule).
12. Deleting `settings/counters` or `settings/qris`.
