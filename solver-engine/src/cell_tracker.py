import numpy as np


class CellTracker:
    def __init__(self, geometry, cells_config, ns_solver, poisson_solver, temp_solver=None):
        self.geo = geometry
        self.count = cells_config['count']
        self.diameter = cells_config['diameter'] * 1e-6
        self.radius = self.diameter / 2.0
        self.cell_density = cells_config['density']
        self.permittivity = cells_config['permittivity']
        
        self.ns_solver = ns_solver
        self.poisson_solver = poisson_solver
        self.temp_solver = temp_solver
        
        self.mass = (4.0/3.0) * np.pi * self.radius**3 * self.cell_density
        self.fluid_density = ns_solver.rho
        self.mu0 = ns_solver.mu0
        
        eps0 = 8.854e-12
        self.eps_medium = eps0 * 80.0
        self.eps_particle = eps0 * self.permittivity
        self.f_cm = (self.eps_particle - self.eps_medium) / (self.eps_particle + 2 * self.eps_medium)
        
        self.positions = np.zeros((self.count, 2))
        self.velocities = np.zeros((self.count, 2))
        self.active = np.ones(self.count, dtype=bool)
        
        self._initialize_positions()

    def _initialize_positions(self):
        inlet_y = self.geo.y[self.geo.mask[0, :]]
        if len(inlet_y) == 0:
            inlet_y = np.array([self.geo.height / 2])
        
        for i in range(self.count):
            y_idx = np.random.randint(0, len(inlet_y))
            self.positions[i, 0] = 0.0
            self.positions[i, 1] = inlet_y[y_idx] + np.random.uniform(-self.radius, self.radius)
            self.velocities[i, :] = 0.0

    def _get_local_viscosity(self, pos):
        if self.temp_solver is not None and self.temp_solver.enabled:
            T = self.temp_solver.get_temperature_at(pos[0], pos[1])
            beta = self.temp_solver.beta
            T0 = self.temp_solver.T0
            mu = self.mu0 * np.exp(-beta * (T - T0))
            return np.clip(mu, 0.1 * self.mu0, 10.0 * self.mu0)
        return self.mu0

    def _compute_forces(self, pos, vel):
        x, y = pos
        
        u_f, v_f = self.ns_solver.get_velocity_at(x, y)
        v_fluid = np.array([u_f, v_f])
        
        mu_local = self._get_local_viscosity(pos)
        gamma_local = 6.0 * np.pi * mu_local * self.radius
        F_drag = gamma_local * (v_fluid - vel)
        
        F_dep = np.zeros(2)
        if self.poisson_solver.enabled:
            grad_E2_x, grad_E2_y = self.poisson_solver.get_field_magnitude_squared_gradient(x, y)
            F_dep = 2.0 * np.pi * self.eps_medium * self.radius**3 * np.real(self.f_cm) * np.array([grad_E2_x, grad_E2_y])
        
        F_gravity = np.array([0.0, -self.mass * 9.81])
        F_buoyancy = np.array([0.0, (4.0/3.0) * np.pi * self.radius**3 * self.fluid_density * 9.81])
        
        return F_drag + F_dep + F_gravity + F_buoyancy

    def _derivative(self, state):
        pos = state[:2]
        vel = state[2:]
        force = self._compute_forces(pos, vel)
        acc = force / self.mass
        return np.concatenate([vel, acc])

    def _rk4_step(self, state, dt):
        k1 = self._derivative(state)
        k2 = self._derivative(state + 0.5 * dt * k1)
        k3 = self._derivative(state + 0.5 * dt * k2)
        k4 = self._derivative(state + dt * k3)
        return state + (dt / 6.0) * (k1 + 2*k2 + 2*k3 + k4)

    def step(self, dt):
        for i in range(self.count):
            if not self.active[i]:
                continue
            
            state = np.concatenate([self.positions[i, :], self.velocities[i, :]])
            new_state = self._rk4_step(state, dt)
            
            new_pos = new_state[:2]
            new_vel = new_state[2:]
            
            if not self.geo.is_inside(new_pos[0], new_pos[1]):
                if new_pos[0] >= self.geo.width or new_pos[0] < 0:
                    self.active[i] = False
                else:
                    nx, ny = new_pos
                    if nx < 0:
                        nx = 0
                    if nx >= self.geo.width:
                        nx = self.geo.width - self.geo.dx
                    if ny < 0:
                        ny = self.geo.dy
                    if ny >= self.geo.height:
                        ny = self.geo.height - self.geo.dy
                    
                    if self.geo.is_inside(nx, ny):
                        new_pos = np.array([nx, ny])
                        new_vel = np.array([0.0, 0.0])
                    else:
                        self.active[i] = False
            
            if self.active[i]:
                self.positions[i, :] = new_pos
                self.velocities[i, :] = new_vel

    def get_state(self):
        return {
            'positions': self.positions.copy(),
            'velocities': self.velocities.copy(),
            'active': self.active.copy()
        }
