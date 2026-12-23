import Head from 'next/head';
import Link from 'next/link';
import { Stack, Typography, Button } from '@mui/material';

export default function Engineering() {
  return <main style={{maxWidth:760,margin:'0 auto',padding:'48px 20px',color:'#352c24'}}>
    <Head><title>Engineering case study | Veloura</title><meta name="description" content="Veloura checkout and inventory engineering walkthrough."/></Head>
    <Stack spacing={3}>
      <Typography component="h1" variant="h3">Veloura: reliable demo checkout</Typography>
      <Typography>This engineering portfolio storefront demonstrates a catalog, a customer order request and administrator-controlled fulfillment. No payment is collected.</Typography>
      <Typography component="h2" variant="h5">The problem</Typography>
      <Typography>A lost response or a repeated click must not create duplicate orders. A concurrent purchase must not oversell stock, and a request must not look like a paid order.</Typography>
      <Typography component="h2" variant="h5">The implementation</Typography>
      <Typography>Customer-scoped request IDs and server-calculated prices bind a request to its original cart. A durable attempt ledger and MongoDB transactions coordinate order creation and inventory reservation. An administrator can process, finish or cancel orders; cancellation releases reserved stock.</Typography>
      <Typography component="h2" variant="h5">What a visitor can verify</Typography>
      <Typography>Browse products without an account, open a product, and see the guest checkout boundary. Signed-out visitors cannot place orders or open protected administration pages. A deterministic shopping guide does not call a paid model.</Typography>
      <Typography component="h2" variant="h5">Evidence and boundaries</Typography>
      <Typography>The inventory release passed 108 backend tests (including 13 isolated MongoDB replica-set integration tests), 18 frontend offline tests and 14 browser scenarios on December 22, 2026. Production checks covered signed-out desktop and mobile flows. Authenticated checkout and admin fulfillment were tested with synthetic data, not real customer orders. This is not a payment gateway.</Typography>
      <Typography>Release verification: <a href="https://github.com/MakhmudSD/veloura-jewelry-backend/actions/runs/51069208956" target="_blank" rel="noopener noreferrer">Backend CI, December 22</a> · <a href="https://github.com/MakhmudSD/veloura-jewelry-frontned/actions/runs/51070204880" target="_blank" rel="noopener noreferrer">Frontend CI, December 22</a></Typography>
      <Button component={Link} href="/product" variant="contained">Browse the catalog</Button>
      <Button component={Link} href="/">Return to storefront</Button>
    </Stack>
  </main>;
}
