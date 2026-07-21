# MAISON ÉCLAT — a 3D perfume showcase

An experimental perfume storefront that trades the usual product grid for a
**WebGL world**: glowing glass flacons float on a polished turntable, you spin
the carousel, click a bottle to glide in and read its story, and drop it in your
bag — all rendered in real time with Three.js.

> **Status: in progress.** Phase 1 (real Stripe checkout) is wired; Phases 2–3
> (database, accounts, admin, shipping/tax/emails) are next. The bottle models
> are generated in code. **Not production-ready** — needs your API keys, a legal/
> tax review, and human review of all generated code before taking real money.

## Tech

- **React 19 + TypeScript + Vite**
- **[@react-three/fiber](https://r3f.docs.pmnd.rs/)** — React renderer for Three.js
- **[@react-three/drei](https://github.com/pmndrs/drei)** — helpers (Environment, reflections, contact shadows)
- **[@react-three/postprocessing](https://github.com/pmndrs/react-postprocessing)** — bloom + vignette
- **[zustand](https://github.com/pmndrs/zustand)** — UI / cart state
- **[Stripe](https://stripe.com)** — hosted Checkout (cards / Apple Pay / Google Pay)
- **Vercel serverless functions** (`/api`) — create checkout sessions server-side
- **Vercel** — hosting · **Supabase** — database & auth *(Phase 2)*

## Run it

```bash
npm install
npm run dev      # http://localhost:5173 — 3D app only (no /api)
npm run build    # production bundle in dist/
npm run preview  # preview the production build
```

> `npm run dev` runs only the front-end, so the **Checkout** button will report
> that the API is unreachable. To run the serverless functions locally, use
> `vercel dev` (see [Payments & deployment](#payments--deployment)).

## Payments & deployment

Checkout uses **Stripe hosted Checkout**: the cart is POSTed to
[`api/checkout.ts`](api/checkout.ts), which re-prices every line from our own
catalogue (the browser's amounts are never trusted), creates a Stripe Checkout
Session, and redirects the customer to Stripe's secure page. **Card details never
touch our servers**, which keeps PCI-DSS scope minimal. On return,
[`CheckoutResult.tsx`](src/ui/CheckoutResult.tsx) shows a confirmation and empties
the bag.

**To take a (test) payment locally:**

1. Create a free Stripe account → grab your **test secret key** (`sk_test_…`) at
   <https://dashboard.stripe.com/test/apikeys>.
2. `cp .env.example .env.local` and set `STRIPE_SECRET_KEY=sk_test_…`
   (`.env.local` is gitignored — never commit keys).
3. `npm i -g vercel && vercel dev` — serves the app **and** the `/api` functions
   together. Check out with test card `4242 4242 4242 4242`, any future expiry/CVC.

**To deploy:** `vercel` (or connect the project in the Vercel dashboard), then add
`STRIPE_SECRET_KEY` under **Project → Settings → Environment Variables**.

## How it works

| Concern | Where |
| --- | --- |
| Product catalogue (drives both 3D + UI) | [`src/data/perfumes.ts`](src/data/perfumes.ts) |
| Cart + selection state | [`src/store/useStore.ts`](src/store/useStore.ts) |
| Procedural glass bottle (lathe geometry) | [`src/three/Bottle.tsx`](src/three/Bottle.tsx) |
| Carousel ring, drag-to-spin, selection | [`src/three/Showcase.tsx`](src/three/Showcase.tsx) |
| Camera rig (overview ↔ close-up) | inside `Showcase.tsx` |
| Studio lighting (offline, no HDR download) | [`src/three/Lighting.tsx`](src/three/Lighting.tsx) |
| Reflective floor + contact shadows | [`src/three/Floor.tsx`](src/three/Floor.tsx) |
| Bloom / vignette | [`src/three/Effects.tsx`](src/three/Effects.tsx) |
| Overlay UI (header, panel, cart, intro) | [`src/ui/`](src/ui/) |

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

## Database & accounts (Supabase)

Phase 2a adds **customer accounts**, **order history**, and **saving paid orders**.
Until you add Supabase keys, these features show a friendly "connect Supabase"
note and the rest of the store works normally.

1. Create a free project at <https://supabase.com>.
2. **SQL Editor → New query** → paste [`supabase/schema.sql`](supabase/schema.sql)
   → **Run**. (Creates tables + Row Level Security: customers can only read
   their own orders; orders are written only by the webhook.)
3. **Project Settings → API** → copy into `.env.local`:
   - `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (browser-safe, RLS-protected)
   - `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (server-only — used by the
     webhook; **never** expose to the browser)
4. **Stripe webhook** (so paid orders get saved): add `STRIPE_WEBHOOK_SECRET`.
   - Local: `stripe listen --forward-to localhost:3000/api/webhook` and use the
     printed `whsec_…`.
   - Production: Stripe Dashboard → Developers → Webhooks → add endpoint
     `https://<your-domain>/api/webhook`, event `checkout.session.completed`.
5. To make yourself an admin (for Phase 2b): after signing up, run in the SQL
   editor `update public.profiles set role = 'admin' where email = 'you@…';`

## Roadmap

- **Phase 1 — checkout ✅** Cart → Stripe hosted Checkout → confirmation.
- **Phase 2a — accounts & orders ✅** Supabase schema + RLS; sign-up / log-in;
  order history; paid orders saved via the Stripe webhook. *(needs your keys to run)*
- **Phase 2b — admin & DB products** Move the catalogue into the DB; admin
  dashboard to manage products, prices, and view/fulfil orders.
- **Phase 3 — shipping, tax & email** Stripe shipping options + Stripe Tax;
  order-confirmation emails (e.g. Resend).

**Also planned**

- Drop in the real reseller product feed (replaces the sample catalogue).
- Real bottle models (`.glb`/`.gltf`) via `useGLTF`, replacing procedural geometry.
- Mobile tuning (lower `dpr`, cheaper glass) and a 2D fallback for no-WebGL devices.
- Code-split the Three.js bundle and lazy-load the scene behind the intro.

## Performance notes

The glass uses `MeshPhysicalMaterial` transmission, which is GPU-heavy. It runs
well on desktop GPUs; on low-end / integrated hardware consider dropping
`transmission` to a cheaper transparent material and lowering the floor
reflection `resolution` in [`Floor.tsx`](src/three/Floor.tsx).
