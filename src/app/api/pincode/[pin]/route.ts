import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

type PincodeResult = { Status?: string; PostOffice?: unknown[] | null }[];

// Only successful lookups are remembered. The postal API sometimes answers
// "No records found" for a real pincode, and caching that blocks checkout there.
const found = new Map<string, PincodeResult>();
const MAX_CACHED = 2000;

const isFound = (data: PincodeResult) =>
  Array.isArray(data) && data[0]?.Status === 'Success' && !!data[0].PostOffice?.length;

async function lookup(pin: string): Promise<PincodeResult> {
  const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
    // Without this Next.js stores the response on disk indefinitely
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
    headers: { 'Accept': 'application/json' },
  });
  if (!res.ok) throw new Error(`Pincode API returned ${res.status}`);
  return res.json();
}

export async function GET(_req: NextRequest, { params }: { params: { pin: string } }) {
  const pin = params.pin.replace(/\D/g, '');
  if (pin.length !== 6) return NextResponse.json({ error: 'Invalid' }, { status: 400 });

  const cached = found.get(pin);
  if (cached) return NextResponse.json(cached);

  try {
    let data = await lookup(pin);
    if (!isFound(data)) data = await lookup(pin); // double-check before calling it invalid
    if (isFound(data)) {
      if (found.size >= MAX_CACHED) found.clear();
      found.set(pin, data);
    }
    return NextResponse.json(data);
  } catch (err) {
    console.error('Pincode API error:', err);
    return NextResponse.json({ error: 'API unreachable' }, { status: 503 });
  }
}
