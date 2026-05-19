import sys
import os
import json
import time
import argparse
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from src.geometry import Geometry
from src.navier_stokes import NavierStokesSolver
from src.poisson import PoissonSolver
from src.temperature import TemperatureSolver
from src.cell_tracker import CellTracker
from src.io_utils import HDF5Writer


def run_simulation(config_path, output_path, progress_callback=None):
    with open(config_path, 'r') as f:
        config = json.load(f)
    
    geo_config = config['geometry']
    sim_config = config['simulation']
    
    nx = sim_config.get('gridResolution', 100)
    ny = int(nx * geo_config['height'] / geo_config['width'])
    geo_config['nx'] = nx
    geo_config['ny'] = ny
    
    total_time = sim_config['totalTime']
    dt_user = sim_config['timeStep']
    
    ncells = config['cells']['count']
    n_saved_frames = 200
    
    thermal_config = config.get('thermal', {'enabled': False})
    joule_heating_enabled = thermal_config.get('enabled', False)
    
    print(f"Initializing simulation:")
    print(f"  Grid: {nx} x {ny}")
    print(f"  Total time: {total_time}s")
    print(f"  Cells: {ncells}")
    print(f"  Joule Heating: {'ON' if joule_heating_enabled else 'OFF'}")
    print(f"  Output: {output_path}")
    
    geometry = Geometry(geo_config)
    ns_solver = NavierStokesSolver(geometry, config['fluid'])
    poisson_solver = PoissonSolver(geometry, config['electric'])
    temp_solver = TemperatureSolver(geometry, thermal_config)
    cell_tracker = CellTracker(geometry, config['cells'], ns_solver, poisson_solver, temp_solver)
    
    ns_solver.initialize()
    poisson_solver.solve()
    temp_solver.initialize()
    
    dx = geometry.dx
    dy = geometry.dy
    
    cfl_max = 0.3
    save_time_interval = total_time / n_saved_frames
    
    writer = HDF5Writer(output_path, config, nx, ny, n_saved_frames + 1, ncells)
    writer.write_grid(geometry.X, geometry.Y)
    
    saved_idx = 0
    current_time = 0.0
    next_save_time = 0.0
    start_time = time.time()
    steps = 0
    
    writer.write_flow(saved_idx, ns_solver.u, ns_solver.v, ns_solver.p)
    writer.write_electric(saved_idx, poisson_solver.phi, poisson_solver.Ex, poisson_solver.Ey)
    writer.write_temperature(saved_idx, temp_solver.T, temp_solver.mu_field)
    state = cell_tracker.get_state()
    writer.write_cells(saved_idx, state['positions'], state['velocities'], state['active'])
    saved_idx += 1
    next_save_time += save_time_interval
    
    while current_time < total_time:
        max_vel = max(np.max(np.abs(ns_solver.u)), np.max(np.abs(ns_solver.v)), 1e-10)
        nu_eff = np.max(ns_solver.nu_field)
        dt_conv = min(dx, dy) / max_vel if max_vel > 0 else 1.0
        dt_visc = min(dx**2, dy**2) / (2 * nu_eff) if nu_eff > 0 else 1.0
        
        dt = cfl_max * min(dt_conv, dt_visc, dt_user)
        dt = min(dt, total_time - current_time)
        
        if joule_heating_enabled:
            temp_solver.step(ns_solver.u, ns_solver.v, poisson_solver.Ex, poisson_solver.Ey, dt)
            ns_solver.update_viscosity_field(temp_solver.mu_field)
        
        ns_solver.step(dt)
        cell_tracker.step(dt)
        
        current_time += dt
        steps += 1
        
        if current_time >= next_save_time and saved_idx <= n_saved_frames:
            writer.write_flow(saved_idx, ns_solver.u, ns_solver.v, ns_solver.p)
            writer.write_electric(saved_idx, poisson_solver.phi, poisson_solver.Ex, poisson_solver.Ey)
            writer.write_temperature(saved_idx, temp_solver.T, temp_solver.mu_field)
            state = cell_tracker.get_state()
            writer.write_cells(saved_idx, state['positions'], state['velocities'], state['active'])
            saved_idx += 1
            next_save_time += save_time_interval
        
        if steps % 100 == 0 and progress_callback:
            progress = int((current_time / total_time) * 100)
            elapsed = time.time() - start_time
            progress_callback(progress, steps, -1, elapsed)
    
    writer.write_flow(saved_idx - 1, ns_solver.u, ns_solver.v, ns_solver.p)
    writer.write_electric(saved_idx - 1, poisson_solver.phi, poisson_solver.Ex, poisson_solver.Ey)
    writer.write_temperature(saved_idx - 1, temp_solver.T, temp_solver.mu_field)
    state = cell_tracker.get_state()
    writer.write_cells(saved_idx - 1, state['positions'], state['velocities'], state['active'])
    
    writer.close()
    
    total_elapsed = time.time() - start_time
    if progress_callback:
        progress_callback(100, steps, steps, total_elapsed)
    
    print(f"\nSimulation completed in {total_elapsed:.2f}s, {steps} steps")
    print(f"Output saved to: {output_path}")
    
    return output_path


def progress_printer(progress, step, total, elapsed):
    eta = (elapsed / max(step, 1)) * (100 / max(progress, 1) * (100 - progress)) if progress < 100 else 0
    total_str = str(total) if total > 0 else "?"
    eta_str = f"{eta:.1f}s" if progress > 0 else "?"
    sys.stdout.write(f"\rProgress: {progress}% | Step {step}/{total_str} | Elapsed: {elapsed:.1f}s | ETA: {eta_str}  ")
    sys.stdout.flush()
    if progress >= 100:
        print()


def main():
    parser = argparse.ArgumentParser(description='Microfluidic Cell Simulation Solver')
    parser.add_argument('--config', required=True, help='Path to simulation config JSON')
    parser.add_argument('--output', required=True, help='Path to output HDF5 file')
    args = parser.parse_args()
    
    run_simulation(args.config, args.output, progress_printer)


if __name__ == '__main__':
    main()
