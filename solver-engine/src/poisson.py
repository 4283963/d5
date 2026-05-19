import numpy as np


class PoissonSolver:
    def __init__(self, geometry, electric_config):
        self.geo = geometry
        self.enabled = electric_config['enabled']
        self.voltage = electric_config.get('voltage', 0.0)
        self.electrodes = electric_config.get('electrodePositions', [])
        
        self.nx = geometry.nx
        self.ny = geometry.ny
        self.dx = geometry.dx
        self.dy = geometry.dy
        
        self.phi = np.zeros((self.nx, self.ny))
        self.Ex = np.zeros((self.nx, self.ny))
        self.Ey = np.zeros((self.nx, self.ny))
        self.mask = geometry.mask

    def _apply_electrode_bc(self):
        if not self.electrodes:
            cx = self.nx // 2
            for j in range(self.ny // 4, 3 * self.ny // 4):
                self.phi[5, j] = self.voltage
                self.phi[self.nx - 6, j] = -self.voltage
        else:
            for idx, (ex, ey) in enumerate(self.electrodes):
                i = int(ex / self.dx)
                j = int(ey / self.dy)
                i = max(0, min(self.nx - 1, i))
                j = max(0, min(self.ny - 1, j))
                v = self.voltage if idx % 2 == 0 else -self.voltage
                self.phi[i, j] = v

    def solve(self, max_iter=200, tol=1e-6):
        if not self.enabled:
            return
        
        self.phi[:] = 0.0
        self._apply_electrode_bc()
        
        bc_mask = np.zeros_like(self.phi, dtype=bool)
        if not self.electrodes:
            cx = self.nx // 2
            for j in range(self.ny // 4, 3 * self.ny // 4):
                bc_mask[5, j] = True
                bc_mask[self.nx - 6, j] = True
        else:
            for ex, ey in self.electrodes:
                i = int(ex / self.dx)
                j = int(ey / self.dy)
                i = max(0, min(self.nx - 1, i))
                j = max(0, min(self.ny - 1, j))
                bc_mask[i, j] = True
        
        for _ in range(max_iter):
            phi_old = self.phi.copy()
            
            self.phi[1:-1, 1:-1] = 0.25 * (
                self.phi[2:, 1:-1] + self.phi[:-2, 1:-1] +
                self.phi[1:-1, 2:] + self.phi[1:-1, :-2]
            )
            
            self.phi[bc_mask] = phi_old[bc_mask]
            self.phi[~self.mask] = 0.0
            
            update_mask = self.mask & ~bc_mask
            if np.any(update_mask):
                error = np.max(np.abs(self.phi[update_mask] - phi_old[update_mask]))
            else:
                error = 0.0
            if error < tol:
                break
        
        self._compute_e_field()

    def _compute_e_field(self):
        self.Ex[1:-1, :] = -(self.phi[2:, :] - self.phi[:-2, :]) / (2 * self.dx)
        self.Ey[:, 1:-1] = -(self.phi[:, 2:] - self.phi[:, :-2]) / (2 * self.dy)
        self.Ex[0, :] = -(self.phi[1, :] - self.phi[0, :]) / self.dx
        self.Ex[-1, :] = -(self.phi[-1, :] - self.phi[-2, :]) / self.dx
        self.Ey[:, 0] = -(self.phi[:, 1] - self.phi[:, 0]) / self.dy
        self.Ey[:, -1] = -(self.phi[:, -1] - self.phi[:, -2]) / self.dy
        self.Ex[~self.mask] = 0.0
        self.Ey[~self.mask] = 0.0

    def get_e_field_at(self, x, y):
        if not self.enabled:
            return 0.0, 0.0
        if x < 0 or x >= self.geo.width or y < 0 or y >= self.geo.height:
            return 0.0, 0.0
        
        i = x / self.dx
        j = y / self.dy
        i0 = int(np.floor(i))
        j0 = int(np.floor(j))
        i0 = max(0, min(self.nx - 2, i0))
        j0 = max(0, min(self.ny - 2, j0))
        
        fx = i - i0
        fy = j - j0
        
        ex = (1-fx)*(1-fy)*self.Ex[i0, j0] + fx*(1-fy)*self.Ex[i0+1, j0] + \
             (1-fx)*fy*self.Ex[i0, j0+1] + fx*fy*self.Ex[i0+1, j0+1]
        ey = (1-fx)*(1-fy)*self.Ey[i0, j0] + fx*(1-fy)*self.Ey[i0+1, j0] + \
             (1-fx)*fy*self.Ey[i0, j0+1] + fx*fy*self.Ey[i0+1, j0+1]
        
        return float(ex), float(ey)

    def get_field_magnitude_squared_gradient(self, x, y):
        if not self.enabled:
            return 0.0, 0.0
        
        eps = 1e-6
        e0 = self.get_field_magnitude_squared(x, y)
        ex_p = self.get_field_magnitude_squared(x + eps, y)
        ex_m = self.get_field_magnitude_squared(x - eps, y)
        ey_p = self.get_field_magnitude_squared(x, y + eps)
        ey_m = self.get_field_magnitude_squared(x, y - eps)
        
        return (ex_p - ex_m) / (2 * eps), (ey_p - ey_m) / (2 * eps)

    def get_field_magnitude_squared(self, x, y):
        ex, ey = self.get_e_field_at(x, y)
        return ex**2 + ey**2
