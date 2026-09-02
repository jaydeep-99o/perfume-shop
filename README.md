# MAISON ÉCLAT — a 3D perfume showcase

An experimental perfume storefront that trades the usual product grid for a
**WebGL world**: glowing glass flacons float on a polished turntable, you spin
the carousel, click a bottle to glide in and read its story, and drop it in your
bag — all rendered in real time with Three.js.

> **Status: in progress.** Checkout (Razorpay), accounts and order history
> (Supabase), and the deployment pipeline (Docker → Jenkins → ECR → EC2, with
> Terraform) are wired. The bottle models are generated in code.
> **Not production-ready** — needs your API keys, TLS in front of it, a legal/
> tax review, and human review of all generated code before taking real money.

## Tech

- **React 19 + TypeScript + Vite**
- **[@react-three/fiber](https://r3f.docs.pmnd.rs/)** — React renderer for Three.js
- **[@react-three/drei](https://github.com/pmndrs/drei)** — helpers (Environment, reflections, contact shadows)
- **[@react-three/postprocessing](https://github.com/pmndrs/react-postprocessing)** — bloom + vignette
- **[zustand](https://github.com/pmndrs/zustand)** — UI / cart state
- **[Razorpay](https://razorpay.com)** — hosted Checkout modal (cards / UPI / netbanking)
- **[Supabase](https://supabase.com)** — Postgres, auth, row-level security
- **Express** — one server for both the API and the built SPA
- **Docker · Jenkins · Terraform · AWS (EC2 + ECR)** — see [DEPLOYMENT.md](DEPLOYMENT.md)

## Run it

```bash
npm install
```

Two terminals — Vite proxies `/api` to the Express server, so the pair behaves
like the single origin it is in production:

```bash
npm run dev
```

```bash
npm run dev:server
```

The store is on <http://localhost:5173>. Other scripts:

| Script | Does |
| --- | --- |
| `npm run build` | client bundle → `dist/`, server → `dist-server/` |
| `npm start` | run the production server (serves both) |
| `npm run lint` | eslint over `src/`, `server/`, config |

Or run the real image:

```bash
docker compose up --build
```

**Without any keys the store still runs** — the 3D world, carousel, product
panel and bag all work; checkout reports that payments are unconfigured and the
account panel shows a "connect Supabase" note. Adding keys turns those on.

## Payments

Checkout uses **Razorpay Checkout**, a hosted modal. The bag is POSTed to
[`server/routes/checkout.ts`](server/routes/checkout.ts), which re-prices every
line from our own catalogue — the browser's amounts are never trusted — and
creates a Razorpay order. The modal collects payment on Razorpay's origin, so
**card details never touch our servers**, keeping PCI-DSS scope minimal.

Two things then confirm the sale, and both check a cryptographic signature:

| Path | Signature | Why it exists |
| --- | --- | --- |
| [`/api/verify`](server/routes/verify.ts) | HMAC of `order_id\|payment_id`, keyed with the API secret | the browser's word is not proof; also the only path that works locally, where Razorpay cannot reach your machine |
| [`/api/webhook`](server/routes/webhook.ts) | HMAC of the **raw request body**, keyed with the webhook secret | authoritative — arrives even if the customer closes the tab, and Razorpay retries it |

Both write through the same idempotent [`persistOrder`](server/lib/orders.ts);
the unique index on `razorpay_order_id` means whichever arrives second does
nothing.

> Razorpay test mode settles in **INR**. Catalogue prices are authored in USD
> and converted in exactly one place — [`src/lib/pricing.ts`](src/lib/pricing.ts)
> — which both the browser and the server import, so the price shown and the
> amount charged cannot disagree.

Setup, keys and test cards: [DEPLOYMENT.md](DEPLOYMENT.md).

## How it works

| Concern | Where |
| --- | --- |
| Product catalogue (drives both 3D + UI) | [`src/data/perfumes.ts`](src/data/perfumes.ts) |
| Currency conversion + formatting | [`src/lib/pricing.ts`](src/lib/pricing.ts) |
| Cart + selection state | [`src/store/useStore.ts`](src/store/useStore.ts) |
| Procedural glass bottle (lathe geometry) | [`src/three/Bottle.tsx`](src/three/Bottle.tsx) |
| Carousel ring, drag-to-spin, selection | [`src/three/Showcase.tsx`](src/three/Showcase.tsx) |
| Camera rig (overview ↔ close-up) | inside `Showcase.tsx` |
| Studio lighting (offline, no HDR download) | [`src/three/Lighting.tsx`](src/three/Lighting.tsx) |
| Reflective floor + contact shadows | [`src/three/Floor.tsx`](src/three/Floor.tsx) |
| Bloom / vignette | [`src/three/Effects.tsx`](src/three/Effects.tsx) |
| Overlay UI (header, panel, cart, intro) | [`src/ui/`](src/ui/) |
| API + static hosting | [`server/`](server/) |
| Authoritative pricing, order persistence | [`server/lib/`](server/lib/) |
| Image, pipeline, infrastructure | [`Dockerfile`](Dockerfile) · [`Jenkinsfile`](Jenkinsfile) · [`infra/terraform/`](infra/terraform/) |

### Adding or restyling a perfume

Everything is data-driven. Add an entry to `perfumes` in
[`src/data/perfumes.ts`](src/data/perfumes.ts): the `accent` colour sets the
glowing liquid, `cap` sets the metallic stopper, and the `shape` params
(`radius`, `height`, `neck`, `shoulder`, `fill`, `cap`) reshape the flacon —
no new 3D assets required. The carousel lays out however many bottles you list.

## Interactions

- **Drag** anywhere to spin the carousel; it idles with a slow auto-rotation.
- **Click a bottle** → camera pushes in, others dim, the product panel slides in.
- **Click empty space** or **Back to collection** → return to the overview.
- **Add to bag** → opens the cart drawer with quantity controls + total.

## Deployment

One container serves the API and the built SPA. Jenkins builds it, pushes to
ECR under the commit SHA, and tells the EC2 host to swap containers; the host
pulls using an IAM instance role, so no AWS credentials are stored on it. A new
image that fails its health check is rolled back automatically.

Full walkthrough — Terraform, Jenkins credentials, operating, costs and known
limitations — in **[DEPLOYMENT.md](DEPLOYMENT.md)**.

## Roadmap

- **Phase 1 — checkout ✅** Bag → Razorpay Checkout → signature-verified confirmation.
- **Phase 2a — accounts & orders ✅** Supabase schema + RLS; sign-up / log-in;
  order history; paid orders persisted from both the webhook and the verify
  endpoint. *(needs your keys to run)*
- **Phase 2b — admin & DB products** Move the catalogue into the DB; admin
  dashboard to manage products, prices, and view/fulfil orders.
- **Phase 3 — shipping, tax & email** Shipping options and tax;
  order-confirmation emails (e.g. Resend).

**Also planned**

- **TLS.** Currently HTTP only — which also means Razorpay will not deliver
  webhooks to it. A domain plus a certificate is the first thing to add.
- Drop in the real reseller product feed (replaces the sample catalogue).
- Real bottle models (`.glb`/`.gltf`) via `useGLTF`, replacing procedural geometry.
- Mobile tuning (lower `dpr`, cheaper glass) and a 2D fallback for no-WebGL devices.
- Lazy-load the Three.js chunk behind the intro gate.

## Performance notes

The glass uses `MeshPhysicalMaterial` transmission, which is GPU-heavy. It runs
well on desktop GPUs; on low-end / integrated hardware consider dropping
`transmission` to a cheaper transparent material and lowering the floor
reflection `resolution` in [`Floor.tsx`](src/three/Floor.tsx).

The bundle is split so Three.js sits in its own chunk (~1 MB, 278 kB gzipped)
separate from application code (~24 kB), so a UI change does not invalidate the
large chunk in returning visitors' caches. It is still eagerly loaded — moving
it behind the intro gate is on the list above.
