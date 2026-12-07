export interface UserProfile {
  id: string;
  name: string;
  email: string;
  onboardingCompleted: boolean;
}

export abstract class UserAccountRepository {
  abstract profile(userId: string): Promise<UserProfile | null>;
  abstract completeOnboarding(userId: string): Promise<void>;
  /** Delete the user and everything that belongs to them, in one transaction. */
  abstract erase(userId: string): Promise<void>;
}
