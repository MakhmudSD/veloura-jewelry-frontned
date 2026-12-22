import type { NextApiRequest, NextApiResponse } from 'next';
import { guideQuestion, guideReply } from '../../../libs/assistant/guide';

// Legacy clients receive the same SSE shape, but the public endpoint cannot spend
// provider credits; restore live AI only with server-side authorization and durable quota.
export const config = { api: { bodyParser: { sizeLimit: '32kb' } } };

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const question = guideQuestion(req.body);
  if (!question) return res.status(400).json({ error: 'Enter a valid question (up to 1,000 characters).' });
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store, no-transform',
  });
  res.write(`data: ${JSON.stringify({ delta: 'Shopping guide (not live AI): ' + guideReply(question) })}\n\n`);
  res.write('data: {"done":true}\n\n');
  return res.end();
}
