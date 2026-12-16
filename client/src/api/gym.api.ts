import apiClient from './client';

export const memberApi = {
  getMe: (id: number) => apiClient.get(`/members/${id}`),
  getStats: (id: number) => apiClient.get(`/members/${id}/stats`),
  update: (id: number, data: object) => apiClient.put(`/members/${id}`, data),
};

export const membershipApi = {
  getMemberships: () => apiClient.get('/memberships'),
  validateCoupon: (data: { code: string; tier: string; durationMonths: number }) =>
    apiClient.post('/memberships/validate-coupon', data),
  create: (data: {
    tier: string;
    durationMonths: number;
    autoRenew?: boolean;
    couponCode?: string;
    paymentMethod?: string;
    idempotencyKey?: string;
  }) => apiClient.post('/memberships', data),
  update: (id: number, data: object) => apiClient.put(`/memberships/${id}`, data),
};

export const gymApi = {
  getSections: () => apiClient.get('/gym/sections'),
  getOccupancy: () => apiClient.get('/gym/occupancy'),
  getEquipment: (sectionId?: number) => apiClient.get('/gym/equipment', { params: { sectionId } }),
};

export const adminApi = {
  getDashboard: () => apiClient.get('/admin/dashboard'),
  getRules: () => apiClient.get('/admin/rules'),
  updateRule: (id: number, data: object) => apiClient.put(`/admin/rules/${id}`, data),
  getTrainers: () => apiClient.get('/admin/trainers'),
  createTrainer: (data: object) => apiClient.post('/admin/trainers', data),
  updateTrainer: (id: number, data: object) => apiClient.put(`/admin/trainers/${id}`, data),
  getMembers: () => apiClient.get('/members'),
  updateMemberStatus: (memberId: number, isActive: boolean) =>
    apiClient.put(`/admin/members/${memberId}/status`, { isActive }),
  reconcileOccupancy: () => apiClient.post('/admin/occupancy/reconcile'),
  getPayments: () => apiClient.get('/admin/payments'),
  getPaymentSummary: () => apiClient.get('/admin/payments/summary'),
  getCoupons: () => apiClient.get('/admin/coupons'),
  createCoupon: (data: object) => apiClient.post('/admin/coupons', data),
  updateCoupon: (id: number, data: object) => apiClient.put(`/admin/coupons/${id}`, data),
};

export const achievementApi = {
  getAll: () => apiClient.get('/achievements'),
  getMember: (memberId: number) => apiClient.get(`/achievements/member/${memberId}`),
};
