import { NextRequest, NextResponse } from 'next/server';

import { removeAuthToken, removeCartId } from '@/lib/data/cookies';

const DEFAULT_REGION = process.env.NEXT_PUBLIC_DEFAULT_REGION || 'bd';

export async function POST(request: NextRequest) {
  await removeAuthToken();
  await removeCartId();

  const locale = request.nextUrl.searchParams.get('locale') || DEFAULT_REGION;
  return NextResponse.redirect(new URL(`/${locale}`, request.url), 303);
}
