import numpy as np


class TemperatureSolver:
    def __init__(self, geometry, thermal_config):
        self.geo = geometry
        self.enabled = thermal_config.get('enabled', False)
        self.T0 = thermal_config.get('referenceTemperature', 298.15)
        self.heating_power = thermal_config.get('heatingPower', 1.0)
        
        self.rho = thermal_config.get('density', 1000.0)
        self.cp = thermal_config.get('specificHeat', 4186.0)
        self.k = thermal_config.get('thermalConductivity', 0.6)
        self.sigma = thermal_config.get('electricalConductivity', 1.5)
        
        self.mu0 = thermal_config.get('referenceViscosity', 1e-3)
        self.beta = thermal_config.get('viscosityTemperatureCoeff', 0.02)
        
        self.nx = geometry.nx
        self.ny = geometry.ny
        self.dx = geometry.dx
        self.dy = geometry.dy
        
        self.T = np.ones((self.nx, self.ny), dtype=np.float64) * self.T0
        self.mu_field = np.ones((self.nx, self.ny), dtype=np.float64) * self.mu0
        self.mask = geometry.mask
        
        self.wall_mask = np.zeros_like(self.mask)
        self.wall_mask[:, 0] = True
        self.wall_mask[:, -1] = True
        self.wall_mask[0, :] = True
        self.wall_mask[-1, :] = True
        self.wall_mask[~self.mask] = True
        
        self.wall_rows, self.wall_cols = np.where(self.wall_mask)

    def initialize(self):
        self.T[:] = self.T0
        self._update_viscosity_field()

    def _update_viscosity_field(self):
        self.mu_field = self.mu0 * np.exp(-self.beta * (self.T - self.T0))
        self.mu_field[~self.mask] = self.mu0
        self.mu_field = np.clip(self.mu_field, 0.1 * self.mu0, 10.0 * self.mu0)

    def get_viscosity_at(self, i, j):
        i = max(0, min(self.nx - 1, i))
        j = max(0, min(self.ny - 1, j))
        return float(self.mu_field[i, j])

    def _apply_bc(self):
        self.T[self.wall_rows, self.wall_cols] = self.T0
        self.T[~self.mask] = self.T0

    def step(self, u, v, Ex, Ey, dt):
        if not self.enabled:
            return
        
        T_new = self.T.copy()
        
        u_center = 0.5 * (u[:-1, :] + u[1:, :])
        v_center = 0.5 * (v[:, :-1] + v[:, 1:])
        
        u_avg = np.zeros_like(self.T)
        v_avg = np.zeros_like(self.T)
        u_avg[1:-1, 1:-1] = 0.25 * (u[1:-1, 1:-1] + u[2:, 1:-1] + u[1:-1, 1:-1] + u[1:-1, 1:-1])
        v_avg[1:-1, 1:-1] = 0.25 * (v[1:-1, 1:-1] + v[1:-1, 2:] + v[1:-1, 1:-1] + v[1:-1, 1:-1])
        
        u_pos = np.maximum(u_avg[1:-1, 1:-1], 0)
        u_neg = np.minimum(u_avg[1:-1, 1:-1], 0)
        v_pos = np.maximum(v_avg[1:-1, 1:-1], 0)
        v_neg = np.minimum(v_avg[1:-1, 1:-1], 0)
        
        T_upwind = (
            -u_pos * (self.T[1:-1, 1:-1] - self.T[:-2, 1:-1]) / self.dx
            -u_neg * (self.T[2:, 1:-1] - self.T[1:-1, 1:-1]) / self.dx
            -v_pos * (self.T[1:-1, 1:-1] - self.T[1:-1, :-2]) / self.dy
            -v_neg * (self.T[1:-1, 2:] - self.T[1:-1, 1:-1]) / self.dy
        )
        
        lap_T = (
            (self.T[2:, 1:-1] + self.T[:-2, 1:-1] - 2 * self.T[1:-1, 1:-1]) / self.dx**2 +
            (self.T[1:-1, 2:] + self.T[1:-1, :-2] - 2 * self.T[1:-1, 1:-1]) / self.dy**2
        )
        
        joule_heat = self.sigma * (Ex[1:-1, 1:-1]**2 + Ey[1:-1, 1:-1]**2) * self.heating_power
        
        diffusion = (self.k / (self.rho * self.cp)) * lap_T
        source = joule_heat / (self.rho * self.cp)
        
        dT_dt = -T_upwind + diffusion + source
        
        T_new[1:-1, 1:-1] = self.T[1:-1, 1:-1] + dt * dT_dt
        
        self.T = T_new
        self._apply_bc()
        self._update_viscosity_field()

    def get_temperature_at(self, x, y):
        if not self.enabled:
            return self.T0
        if x < 0 or x >= self.geo.width or y < 0 or y >= self.geo.height:
            return self.T0
        
        i = x / self.dx
        j = y / self.dy
        i0 = int(np.floor(i))
        j0 = int(np.floor(j))
        i0 = max(0, min(self.nx - 2, i0))
        j0 = max(0, min(self.ny - 2, j0))
        
        fx = i - i0
        fy = j - j0
        
        T = (1-fx)*(1-fy)*self.T[i0, j0] + fx*(1-fy)*self.T[i0+1, j0] + \
            (1-fx)*fy*self.T[i0, j0+1] + fx*fy*self.T[i0+1, j0+1]
        
        return float(T)
