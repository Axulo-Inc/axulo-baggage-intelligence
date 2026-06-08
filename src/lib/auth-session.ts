import { AuthService, AuthContext } from '../services/auth';
import { NextRequest } from 'next/server';

/**
 * Gets the current auth context from the request.
 * In development, if no external ID is provided, it falls back to a mock context.
 */
export async function getAuthSession(req: NextRequest): Promise<AuthContext | null> {
  const externalId = req.headers.get('x-user-id');
  
  if (externalId) {
    return await AuthService.getContext(externalId);
  }

  // Fallback to mock context for development
  return await AuthService.getMockContext();
}
