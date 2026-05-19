import h5py
import numpy as np
import os


class HDF5Writer:
    def __init__(self, filepath, config, nx, ny, nt, ncells):
        self.filepath = filepath
        os.makedirs(os.path.dirname(filepath), exist_ok=True)
        
        self.file = h5py.File(filepath, 'w')
        
        config_grp = self.file.create_group('config')
        config_grp.attrs['name'] = config.get('name', 'simulation')
        config_grp.attrs['total_time'] = config['simulation']['totalTime']
        config_grp.attrs['time_step'] = config['simulation']['timeStep']
        config_grp.attrs['nx'] = nx
        config_grp.attrs['ny'] = ny
        config_grp.attrs['ncells'] = ncells
        config_grp.attrs['nt'] = nt
        
        grid_grp = self.file.create_group('grid')
        self.dset_x = grid_grp.create_dataset('x', (nx, ny), dtype='f8')
        self.dset_y = grid_grp.create_dataset('y', (nx, ny), dtype='f8')
        
        flow_grp = self.file.create_group('flow')
        self.dset_ux = flow_grp.create_dataset('velocity_x', (nt, nx, ny), dtype='f4', compression='gzip')
        self.dset_uy = flow_grp.create_dataset('velocity_y', (nt, nx, ny), dtype='f4', compression='gzip')
        self.dset_p = flow_grp.create_dataset('pressure', (nt, nx, ny), dtype='f4', compression='gzip')
        
        elec_grp = self.file.create_group('electric')
        self.dset_phi = elec_grp.create_dataset('potential', (nt, nx, ny), dtype='f4', compression='gzip')
        self.dset_ex = elec_grp.create_dataset('e_field_x', (nt, nx, ny), dtype='f4', compression='gzip')
        self.dset_ey = elec_grp.create_dataset('e_field_y', (nt, nx, ny), dtype='f4', compression='gzip')
        
        temp_grp = self.file.create_group('temperature')
        self.dset_T = temp_grp.create_dataset('temperature', (nt, nx, ny), dtype='f4', compression='gzip')
        self.dset_mu = temp_grp.create_dataset('viscosity', (nt, nx, ny), dtype='f4', compression='gzip')
        
        cells_grp = self.file.create_group('cells')
        self.dset_cx = cells_grp.create_dataset('position_x', (nt, ncells), dtype='f4', compression='gzip')
        self.dset_cy = cells_grp.create_dataset('position_y', (nt, ncells), dtype='f4', compression='gzip')
        self.dset_cvx = cells_grp.create_dataset('velocity_x', (nt, ncells), dtype='f4', compression='gzip')
        self.dset_cvy = cells_grp.create_dataset('velocity_y', (nt, ncells), dtype='f4', compression='gzip')
        self.dset_active = cells_grp.create_dataset('active', (nt, ncells), dtype='u1', compression='gzip')
        
        self.current_step = 0

    def write_grid(self, X, Y):
        self.dset_x[:] = X
        self.dset_y[:] = Y

    def write_flow(self, step, u, v, p):
        if step < self.dset_ux.shape[0]:
            self.dset_ux[step] = u
            self.dset_uy[step] = v
            self.dset_p[step] = p

    def write_electric(self, step, phi, Ex, Ey):
        if step < self.dset_phi.shape[0]:
            self.dset_phi[step] = phi
            self.dset_ex[step] = Ex
            self.dset_ey[step] = Ey

    def write_temperature(self, step, T, mu):
        if step < self.dset_T.shape[0]:
            self.dset_T[step] = T
            self.dset_mu[step] = mu

    def write_cells(self, step, positions, velocities, active):
        if step < self.dset_cx.shape[0]:
            self.dset_cx[step] = positions[:, 0]
            self.dset_cy[step] = positions[:, 1]
            self.dset_cvx[step] = velocities[:, 0]
            self.dset_cvy[step] = velocities[:, 1]
            self.dset_active[step] = active.astype('u1')

    def close(self):
        self.file.close()


def read_hdf5_metadata(filepath):
    with h5py.File(filepath, 'r') as f:
        config = dict(f['config'].attrs)
        result = {
            'config': config,
            'datasets': {}
        }
        for group_name in ['grid', 'flow', 'electric', 'temperature', 'cells']:
            if group_name in f:
                result['datasets'][group_name] = list(f[group_name].keys())
        return result


def read_hdf5_timeseries(filepath, dataset_path, start=0, end=None, stride=1):
    with h5py.File(filepath, 'r') as f:
        dset = f[dataset_path]
        if end is None:
            end = dset.shape[0]
        return dset[start:end:stride]


def read_hdf5_slice(filepath, dataset_path, time_idx):
    with h5py.File(filepath, 'r') as f:
        dset = f[dataset_path]
        return dset[time_idx]
