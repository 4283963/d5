import numpy as np


class Geometry:
    def __init__(self, config):
        self.type = config['type']
        self.width = config['width']
        self.height = config['height']
        self.channel_width = config.get('channelWidth', 100e-6)
        self.nx = config.get('nx', 100)
        self.ny = config.get('ny', 50)
        self.dx = self.width / (self.nx - 1)
        self.dy = self.height / (self.ny - 1)
        self.x = np.linspace(0, self.width, self.nx)
        self.y = np.linspace(0, self.height, self.ny)
        self.X, self.Y = np.meshgrid(self.x, self.y, indexing='ij')
        self.mask = self._create_mask()

    def _create_mask(self):
        mask = np.ones((self.nx, self.ny), dtype=bool)
        if self.type == 'rect':
            pass
        elif self.type == 'cross':
            cx = self.width / 2
            cy = self.height / 2
            w = self.channel_width
            
            horizontal = np.abs(self.X - cx) <= w/2
            vertical = np.abs(self.Y - cy) <= w/2
            mask = horizontal | vertical
        elif self.type == 'serpentine':
            num_channels = 4
            channel_spacing = self.height / (num_channels + 1)
            for i in range(num_channels):
                y_center = channel_spacing * (i + 1)
                in_channel = np.abs(self.Y - y_center) < self.channel_width / 2
                if i % 2 == 0:
                    mask[in_channel] = True
                    mask[in_channel & (self.X < self.width * 0.1)] = False
                    mask[in_channel & (self.X > self.width * 0.9)] = False
                else:
                    mask[in_channel] = True
                    mask[in_channel & (self.X < self.width * 0.1)] = False
                    mask[in_channel & (self.X > self.width * 0.9)] = False
            for i in range(num_channels - 1):
                y1 = channel_spacing * (i + 1)
                y2 = channel_spacing * (i + 2)
                if i % 2 == 0:
                    connector_x = self.width * 0.9
                    connector = (np.abs(self.X - connector_x) < self.channel_width/2) & \
                                (self.Y > min(y1, y2)) & (self.Y < max(y1, y2))
                else:
                    connector_x = self.width * 0.1
                    connector = (np.abs(self.X - connector_x) < self.channel_width/2) & \
                                (self.Y > min(y1, y2)) & (self.Y < max(y1, y2))
                mask[connector] = True
        return mask

    def get_bc_mask(self):
        bc = np.zeros((self.nx, self.ny), dtype=int)
        bc[0, :] = 1
        bc[-1, :] = 2
        bc[:, 0] = 3
        bc[:, -1] = 3
        bc[~self.mask] = 3
        return bc

    def get_inlet_mask(self):
        mask = np.zeros((self.nx, self.ny), dtype=bool)
        mask[0, self.mask[0, :]] = True
        return mask

    def get_outlet_mask(self):
        mask = np.zeros((self.nx, self.ny), dtype=bool)
        mask[-1, self.mask[-1, :]] = True
        return mask

    def is_inside(self, x, y):
        if x < 0 or x >= self.width or y < 0 or y >= self.height:
            return False
        i = int(x / self.dx)
        j = int(y / self.dy)
        i = max(0, min(self.nx - 1, i))
        j = max(0, min(self.ny - 1, j))
        return self.mask[i, j]
