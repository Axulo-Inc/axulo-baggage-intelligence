import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/lib/auth-session';

export async function GET(req: NextRequest) {
  const session = await getAuthSession(req);

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      role: session.user.role,
    },
    organization: {
      id: session.organization.id,
      name: session.organization.name,
      slug: session.organization.slug,
      type: session.organization.type,
    }
  });
}
