import apiClient from './client';

export interface MemberRegisterPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string;
  dateOfBirth: string;
  gender: string;
}

export const authApi = {
  login: (email: string, password: string, rememberMe = false) =>
    apiClient.post('/auth/login', { email, password, rememberMe }),

  register: (data: MemberRegisterPayload) =>
    apiClient.post('/auth/register', data),

  logout: () => apiClient.post('/auth/logout'),

  logoutAll: () => apiClient.post('/auth/logout-all'),

  getMe: () => apiClient.get('/auth/me'),

  forgotPassword: (email: string) =>
    apiClient.post('/auth/forgot-password', { email }),

  validateResetToken: (token: string) =>
    apiClient.get('/auth/reset-password/validate', { params: { token } }),

  resetPassword: (payload: { token: string; newPassword: string; confirmPassword: string }) =>
    apiClient.post('/auth/reset-password', payload),

  changePassword: (payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => apiClient.post('/auth/change-password', payload),
};
