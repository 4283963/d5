import numpy as np


class NavierStokesSolver:
    def __init__(self, geometry, fluid_config):
        self.geo = geometry
        self.rho = fluid_config['density']
        self.mu0 = fluid_config['viscosity']
        self.inlet_vel = fluid_config['inletVelocity']
        self.nu0 = self.mu0 / self.rho
        
        self.nx = geometry.nx
        self.ny = geometry.ny
        self.dx = geometry.dx
        self.dy = geometry.dy
        
        self.u = np.zeros((self.nx, self.ny), dtype=np.float64)
        self.v = np.zeros((self.nx, self.ny), dtype=np.float64)
        self.p = np.zeros((self.nx, self.ny), dtype=np.float64)
        self.u_star = np.zeros((self.nx, self.ny), dtype=np.float64)
        self.v_star = np.zeros((self.nx, self.ny), dtype=np.float64)
        
        self.nu_field = np.ones((self.nx, self.ny), dtype=np.float64) * self.nu0
        
        self.mask = geometry.mask.astype(bool)
        
        self.wall_mask = np.zeros_like(self.mask)
        self.wall_mask[:, 0] = True
        self.wall_mask[:, -1] = True
        self.wall_mask[~self.mask] = True
        
        self.inlet_mask = np.zeros_like(self.mask)
        self.inlet_mask[0, :] = self.mask[0, :]
        
        self.outlet_mask = np.zeros_like(self.mask)
        self.outlet_mask[-1, :] = self.mask[-1, :]
        
        self.inlet_rows, self.inlet_cols = np.where(self.inlet_mask)
        self.outlet_rows, self.outlet_cols = np.where(self.outlet_mask)
        self.wall_rows, self.wall_cols = np.where(self.wall_mask)

    def initialize(self):
        self.u[self.inlet_mask] = self.inlet_vel
        self.v[self.inlet_mask] = 0.0
        self.p[:] = 0.0
        self.nu_field[:] = self.nu0

    def update_viscosity_field(self, mu_field):
        self.nu_field = mu_field / self.rho
        self.nu_field[~self.mask] = self.nu0
        self.nu_field = np.clip(self.nu_field, 0.1 * self.nu0, 10.0 * self.nu0)

    def _apply_bc(self, field, field_name='u'):
        field[~self.mask] = 0.0
        
        if len(self.wall_rows) > 0:
            field[self.wall_rows, self.wall_cols] = 0.0
        
        if len(self.inlet_rows) > 0:
            if field_name == 'u':
                field[self.inlet_rows, self.inlet_cols] = self.inlet_vel
            else:
                field[self.inlet_rows, self.inlet_cols] = 0.0
        
        for i, j in zip(self.outlet_rows, self.outlet_cols):
            if i > 0:
                field[i, j] = field[i-1, j]

    def _advection_diffusion_variable_nu(self, f, vel_u, vel_v, dt, nu_field):
        f_new = f.copy()
        
        u_avg = 0.5 * (vel_u[1:-1, 1:-1] + vel_u[2:, 1:-1])
        v_avg = 0.5 * (vel_v[1:-1, 1:-1] + vel_v[1:-1, 2:])
        
        u_pos = np.maximum(u_avg, 0)
        u_neg = np.minimum(u_avg, 0)
        v_pos = np.maximum(v_avg, 0)
        v_neg = np.minimum(v_avg, 0)
        
        f_x_upwind = (
            -u_pos * (f[1:-1, 1:-1] - f[:-2, 1:-1]) / self.dx
            -u_neg * (f[2:, 1:-1] - f[1:-1, 1:-1]) / self.dx
            -v_pos * (f[1:-1, 1:-1] - f[1:-1, :-2]) / self.dy
            -v_neg * (f[1:-1, 2:] - f[1:-1, 1:-1]) / self.dy
        )
        
        adv = f_x_upwind
        
        nu_interior = nu_field[1:-1, 1:-1]
        
        d2f_dx2 = (f[2:, 1:-1] + f[:-2, 1:-1] - 2 * f[1:-1, 1:-1]) / self.dx**2
        d2f_dy2 = (f[1:-1, 2:] + f[1:-1, :-2] - 2 * f[1:-1, 1:-1]) / self.dy**2
        
        dnu_dx = (nu_field[2:, 1:-1] - nu_field[:-2, 1:-1]) / (2 * self.dx)
        dnu_dy = (nu_field[1:-1, 2:] - nu_field[1:-1, :-2]) / (2 * self.dy)
        
        df_dx = (f[2:, 1:-1] - f[:-2, 1:-1]) / (2 * self.dx)
        df_dy = (f[1:-1, 2:] - f[1:-1, :-2]) / (2 * self.dy)
        
        diff = nu_interior * (d2f_dx2 + d2f_dy2) + dnu_dx * df_dx + dnu_dy * df_dy
        
        f_new[1:-1, 1:-1] = f[1:-1, 1:-1] + dt * (adv + diff)
        
        return f_new

    def _advection_diffusion_constant_nu(self, f, vel_u, vel_v, dt, nu):
        f_new = f.copy()
        
        u_avg = 0.5 * (vel_u[1:-1, 1:-1] + vel_u[2:, 1:-1])
        v_avg = 0.5 * (vel_v[1:-1, 1:-1] + vel_v[1:-1, 2:])
        
        u_pos = np.maximum(u_avg, 0)
        u_neg = np.minimum(u_avg, 0)
        v_pos = np.maximum(v_avg, 0)
        v_neg = np.minimum(v_avg, 0)
        
        f_x_upwind = (
            -u_pos * (f[1:-1, 1:-1] - f[:-2, 1:-1]) / self.dx
            -u_neg * (f[2:, 1:-1] - f[1:-1, 1:-1]) / self.dx
            -v_pos * (f[1:-1, 1:-1] - f[1:-1, :-2]) / self.dy
            -v_neg * (f[1:-1, 2:] - f[1:-1, 1:-1]) / self.dy
        )
        
        adv = f_x_upwind
        
        if nu > 0:
            lap = (f[2:, 1:-1] + f[:-2, 1:-1] - 2*f[1:-1, 1:-1]) / self.dx**2 + \
                  (f[1:-1, 2:] + f[1:-1, :-2] - 2*f[1:-1, 1:-1]) / self.dy**2
            diff = nu * lap
        else:
            diff = 0.0
        
        f_new[1:-1, 1:-1] = f[1:-1, 1:-1] + dt * (adv + diff)
        
        return f_new

    def _predict_velocity(self, dt):
        self.u_star = self._advection_diffusion_variable_nu(self.u, self.u, self.v, dt, self.nu_field)
        self.v_star = self._advection_diffusion_variable_nu(self.v, self.u, self.v, dt, self.nu_field)
        self._apply_bc(self.u_star, 'u')
        self._apply_bc(self.v_star, 'v')

    def _solve_pressure_poisson(self, dt, max_iter=100, tol=1e-5):
        rhs = (self.rho / dt) * (
            (self.u_star[2:, 1:-1] - self.u_star[:-2, 1:-1]) / (2 * self.dx) +
            (self.v_star[1:-1, 2:] - self.v_star[1:-1, :-2]) / (2 * self.dy)
        )
        
        rhs_shape = rhs.shape
        expected_shape = (self.nx - 2, self.ny - 2)
        if rhs_shape != expected_shape:
            rhs = np.zeros(expected_shape, dtype=rhs.dtype)
        
        for _ in range(max_iter):
            p_old = self.p.copy()
            
            p_interior = 0.25 * (
                self.p[2:, 1:-1] + self.p[:-2, 1:-1] +
                self.p[1:-1, 2:] + self.p[1:-1, :-2] -
                self.dx**2 * rhs
            )
            
            if p_interior.shape == self.p[1:-1, 1:-1].shape:
                self.p[1:-1, 1:-1] = p_interior
            
            self.p[0, :] = self.p[1, :]
            self.p[-1, :] = 0.0
            self.p[:, 0] = self.p[:, 1]
            self.p[:, -1] = self.p[:, -2]
            self.p[~self.mask] = 0.0
            
            error = np.max(np.abs(self.p[self.mask] - p_old[self.mask]))
            if error < tol:
                break

    def _correct_velocity(self, dt):
        u_corr = - (dt / self.rho) * (self.p[2:, 1:-1] - self.p[:-2, 1:-1]) / (2 * self.dx)
        v_corr = - (dt / self.rho) * (self.p[1:-1, 2:] - self.p[1:-1, :-2]) / (2 * self.dy)
        
        if u_corr.shape == self.u[1:-1, 1:-1].shape:
            self.u[1:-1, 1:-1] = self.u_star[1:-1, 1:-1] + u_corr
        if v_corr.shape == self.v[1:-1, 1:-1].shape:
            self.v[1:-1, 1:-1] = self.v_star[1:-1, 1:-1] + v_corr
            
        self._apply_bc(self.u, 'u')
        self._apply_bc(self.v, 'v')

    def step(self, dt):
        self._predict_velocity(dt)
        self._solve_pressure_poisson(dt)
        self._correct_velocity(dt)

    def get_velocity_at(self, x, y):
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
        
        u = (1-fx)*(1-fy)*self.u[i0, j0] + fx*(1-fy)*self.u[i0+1, j0] + \
            (1-fx)*fy*self.u[i0, j0+1] + fx*fy*self.u[i0+1, j0+1]
        v = (1-fx)*(1-fy)*self.v[i0, j0] + fx*(1-fy)*self.v[i0+1, j0] + \
            (1-fx)*fy*self.v[i0, j0+1] + fx*fy*self.v[i0+1, j0+1]
        
        return float(u), float(v)
