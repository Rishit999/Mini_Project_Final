import apiClient from './client';

export const authApi = {
  login: (email: string, password: string) =>
    apiClient.post('/auth/login', { email, password }),

  register: (
    data:
      | {
          role?: 'MEMBER';
          email: string;
          password: string;
          firstName: string;
          lastName: string;
          phone: string;
          dateOfBirth: string;
          gender: string;
        }
      | {
          role: 'ADMIN';
          name: string;
          email: string;
          password: string;
        }
  ) => apiClient.post('/auth/register', data),

  getMe: () => apiClient.get('/auth/me'),
};
