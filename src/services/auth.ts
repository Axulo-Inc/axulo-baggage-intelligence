import { PrismaClient, User, Organization } from '@prisma/client';
import prisma from '../lib/prisma';

export interface AuthContext {
  user: User;
  organization: Organization;
}

export class AuthService {
  /**
   * Gets the current user and their organization based on an external ID (e.g., from Supabase/Clerk).
   * In a real app, this would be called after verifying the session token.
   */
  static async getContext(externalId: string): Promise<AuthContext | null> {
    const user = await prisma.user.findUnique({
      where: { externalId },
      include: { organization: true },
    });

    if (!user || !user.organization) {
      return null;
    }

    return {
      user,
      organization: user.organization,
    };
  }

  /**
   * Helper for development to get a default context if no auth is configured.
   * Pulls the first user from the DB (likely the one created in seed).
   */
  static async getMockContext(): Promise<AuthContext | null> {
    const user = await prisma.user.findFirst({
      include: { organization: true },
      orderBy: { createdAt: 'asc' }
    });

    if (!user || !user.organization) {
      return null;
    }

    return {
      user,
      organization: user.organization,
    };
  }

  /**
   * Check if user has required role
   */
  static hasRole(user: User, allowedRoles: string[]): boolean {
    return allowedRoles.includes(user.role);
  }

  /**
   * Check if user belongs to organization
   */
  static isMember(user: User, organizationId: string): boolean {
    return user.organizationId === organizationId || user.role === 'ADMIN';
  }
}
