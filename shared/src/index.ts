export * from './membershipBenefits';
export * from './policyConfig';
export * from './gymTime';
export * from './qrPayload';
export * from './passwordPolicy';

// User & Auth types
export type UserRole = 'MEMBER' | 'ADMIN' | 'TRAINER';

export interface User {
  id: number;
  email: string;
  role: UserRole;
  createdAt: Date;
}

// Member types
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

export interface Member {
  id: number;
  userId: number;
  firstName: string;
  lastName: string;
  phone: string;
  dateOfBirth: Date;
  gender: Gender;
  profilePhoto?: string;
  emergencyContact?: string;
  joinedAt: Date;
}

// Membership types
export type MembershipTier = 'BASIC' | 'STANDARD' | 'PREMIUM' | 'VIP';
export type MembershipStatus = 'ACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'CANCELLED';

export interface Membership {
  id: number;
  memberId: number;
  tier: MembershipTier;
  status: MembershipStatus;
  startDate: Date;
  endDate: Date;
  monthlyFee: number;
  outstandingDues: number;
  autoRenew: boolean;
}

// Booking types
export type BookingStatus = 'CONFIRMED' | 'PENDING' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';

export interface SlotBooking {
  id: number;
  memberId: number;
  slotId: number;
  status: BookingStatus;
  bookedAt: Date;
  qrToken?: string;
  checkedInAt?: Date;
}

export interface BookingRequest {
  memberId: number;
  slotId: number;
}

export interface BookingRuleResult {
  passed: boolean;
  ruleName: string;
  reason?: string;
}

export interface BookingValidationResult {
  eligible: boolean;
  failedRule?: string;
  reason?: string;
  details?: string;
}

// Slot types
export type SlotStatus = 'AVAILABLE' | 'FULL' | 'CANCELLED';

export interface GymSlot {
  id: number;
  sectionId: number;
  trainerId?: number;
  date: Date;
  startTime: string;
  endTime: string;
  capacity: number;
  bookedCount: number;
  status: SlotStatus;
}

// Gym section types
export type SectionType = 'CARDIO' | 'WEIGHTS' | 'YOGA' | 'PERSONAL_TRAINING' | 'POOL' | 'SAUNA';

export interface GymSection {
  id: number;
  name: string;
  type: SectionType;
  description: string;
  capacity: number;
  currentOccupancy: number;
  color: string;
  position3D: { x: number; y: number; z: number };
}

// API Response types
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// Auth types
export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string;
  dateOfBirth: string;
  gender: Gender;
}

export interface AuthResponse {
  token: string;
  user: User;
  member?: Member;
}

// Achievement types
export type AchievementCategory = 'ATTENDANCE' | 'WORKOUT' | 'BOOKING' | 'MILESTONE' | 'SPECIAL';

export interface Achievement {
  id: number;
  name: string;
  description: string;
  icon: string;
  category: AchievementCategory;
  xpReward: number;
  condition: string;
}

export interface MemberAchievement {
  id: number;
  memberId: number;
  achievementId: number;
  earnedAt: Date;
  achievement: Achievement;
}

// Gym Rules
export interface GymRule {
  id: number;
  ruleKey: string;
  ruleValue: string;
  description: string;
  isActive: boolean;
}
