import axios from "axios";

export const api = axios.create({
    baseURL: (import.meta.env.VITE_API_URL || "").replace(/\/$/, "") + "/api",
    timeout: 180_000,
});

api.interceptors.request.use(config => {
    const token = localStorage.getItem("tuxnet-access-token");
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

api.interceptors.response.use(response => response, error => {
    if (error.response?.status === 401 && !location.pathname.startsWith("/login")) {
        localStorage.removeItem("tuxnet-access-token");
        location.assign("/login");
    }
    return Promise.reject(error);
});
