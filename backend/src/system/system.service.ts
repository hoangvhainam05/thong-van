import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { hashPassword } from '../auth/auth.service';
import { DeliveryRoute, Driver, Role, User, Vehicle, Warehouse } from '../database/entities';
import { CreateDriverDto, CreateVehicleDto, UpdateDriverDto, UpdateVehicleDto, UpdateWarehouseDto } from './fleet.dto';

@Injectable()
export class SystemService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Driver) private readonly driverRepo: Repository<Driver>,
    @InjectRepository(Vehicle) private readonly vehicleRepo: Repository<Vehicle>,
    @InjectRepository(Warehouse) private readonly warehouseRepo: Repository<Warehouse>,
  ) {}

  async drivers() {
    const drivers = await this.driverRepo.find({ relations: ['vehicles'], order: { id: 'ASC' } });
    const users = await this.dataSource.getRepository(User).find({ relations: { driver: true } });
    const emails = new Map(users.filter((user) => user.driver).map((user) => [user.driver!.id, user.email]));
    return drivers.map((driver) => this.driverOut(driver, emails.get(driver.id)));
  }

  async vehicles() {
    const vehicles = await this.vehicleRepo.find({ relations: ['drivers'], order: { id: 'ASC' } });
    return vehicles.map((vehicle) => this.vehicleOut(vehicle));
  }

  async warehouse() {
    const [row] = await this.warehouseRepo.find({ order: { id: 'ASC' }, take: 1 });
    if (!row) throw new NotFoundException('Chưa khai báo kho');
    return { id: row.id, name: row.name, address: row.address, lat: Number(row.lat), lng: Number(row.lng) };
  }

  async updateWarehouse(body: UpdateWarehouseDto) {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(Warehouse);
      const warehouse = await repo.createQueryBuilder('warehouse').orderBy('warehouse.id', 'ASC').setLock('pessimistic_write').getOne();
      if (!warehouse) throw new NotFoundException('Chưa khai báo kho trong hệ thống');
      const coordinatesChanged = Number(warehouse.lat) !== body.lat || Number(warehouse.lng) !== body.lng;
      if (coordinatesChanged) {
        // Các tuyến đã lập giữ kho cũ, kể cả tuyến cũ chưa có ma trận định tuyến.
        const routes = manager.getRepository(DeliveryRoute);
        if (await routes.count({ where: { warehouseId: warehouse.id } })) {
          const previous = await repo.save(repo.create({ name: warehouse.name, address: warehouse.address, lat: warehouse.lat, lng: warehouse.lng }));
          await routes.update({ warehouseId: warehouse.id }, { warehouseId: previous.id });
        }
      }
      warehouse.name = body.name.trim(); warehouse.address = body.address.trim();
      warehouse.lat = String(body.lat); warehouse.lng = String(body.lng);
      const saved = await repo.save(warehouse);
      return { id: saved.id, name: saved.name, address: saved.address, lat: Number(saved.lat), lng: Number(saved.lng) };
    });
  }

  async createDriver(body: CreateDriverDto) {
    const name = body.name.trim();
    const phone = body.phone.trim();
    const passwordHash = await hashPassword(body.password);
    try {
      return await this.dataSource.transaction(async (manager) => {
        const [role] = await manager.query('SELECT id FROM role WHERE code=?', ['DRIVER']);
        if (!role) throw new NotFoundException('Chưa cấu hình vai trò nhân viên giao hàng');
        const driverRepo = manager.getRepository(Driver);
        const [unlinkedDriver] = await manager.query(
          'SELECT d.id FROM driver d LEFT JOIN `user` u ON u.driver_id=d.id WHERE d.phone=? AND u.id IS NULL ORDER BY d.id LIMIT 1',
          [phone],
        );
        let driver: Driver;
        if (unlinkedDriver) {
          driver = await driverRepo.findOneByOrFail({ id: Number(unlinkedDriver.id) });
          driver.name = name;
          driver.active = body.active ?? true;
          driver = await driverRepo.save(driver);
        } else {
          driver = await driverRepo.save(driverRepo.create({ name, phone, active: body.active ?? true }));
        }
        await manager.getRepository(User).save(manager.getRepository(User).create({
          name,
          phone,
          email: body.email?.trim().toLowerCase() || null,
          passwordHash,
          role: { id: role.id } as Role,
          customer: null,
          driver,
          active: body.active ?? true,
          notificationsEnabledAt: null,
        }));
        return this.driverOut(driver, body.email?.trim().toLowerCase() || null);
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Email hoặc số điện thoại đã được dùng cho một tài khoản khác');
      }
      throw error;
    }
  }

  async updateDriver(id: number, body: UpdateDriverDto) {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const driverRepo = manager.getRepository(Driver);
        const driver = await driverRepo.findOne({ where: { id }, relations: ['vehicles'] });
        if (!driver) throw new NotFoundException('Không tìm thấy tài xế');
        if (body.name !== undefined) driver.name = body.name.trim();
        if (body.phone !== undefined) driver.phone = body.phone.trim();
        if (body.active !== undefined) driver.active = body.active;
        const saved = await driverRepo.save(driver);
        const userRepo = manager.getRepository(User);
        const user = await userRepo.findOne({ where: { driver: { id } } });
        if (user) {
          user.name = saved.name;
          user.phone = saved.phone;
          if (body.email !== undefined) user.email = body.email?.trim().toLowerCase() || null;
          if (body.active !== undefined) user.active = body.active;
          await userRepo.save(user);
        }
        return this.driverOut(saved, user?.email);
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Email hoặc số điện thoại đã được dùng cho một tài khoản khác');
      }
      throw error;
    }
  }

  async createVehicle(body: CreateVehicleDto) {
    if (await this.vehicleRepo.exist({ where: { plate: body.plate.trim() } })) throw new ConflictException('Biển số đã tồn tại');
    if (body.driver_ids && body.driver_ids.length > 2) {
      throw new BadRequestException('Mỗi xe chỉ được gắn tối đa 2 tài xế');
    }
    const distinctDriverIds = body.driver_ids ? [...new Set(body.driver_ids)] : [];
    if (distinctDriverIds.length !== (body.driver_ids?.length || 0)) {
      throw new BadRequestException('Không thể chọn trùng tài xế');
    }
    return this.dataSource.transaction(async (manager) => {
      const vRepo = manager.getRepository(Vehicle);
      const vehicle = await vRepo.save(vRepo.create({
        plate: body.plate.trim(),
        capacityM3: String(body.capacity_m3),
        capacityKg: String(body.capacity_kg),
        deliveryType: body.delivery_type ?? 'STANDARD',
        active: body.active ?? true,
      }));

      if (distinctDriverIds.length > 0) {
        await manager.query('DELETE FROM vehicle_driver WHERE driver_id IN (?)', [distinctDriverIds]);
        for (const driverId of distinctDriverIds) {
          await manager.query('INSERT INTO vehicle_driver (vehicle_id, driver_id) VALUES (?, ?)', [vehicle.id, driverId]);
        }
      }

      const reloaded = await vRepo.findOne({ where: { id: vehicle.id }, relations: ['drivers'] });
      return this.vehicleOut(reloaded!);
    });
  }

  async updateVehicle(id: number, body: UpdateVehicleDto) {
    const vehicle = await this.vehicleRepo.findOne({ where: { id }, relations: ['drivers'] });
    if (!vehicle) throw new NotFoundException('Không tìm thấy xe');
    if (body.driver_ids && body.driver_ids.length > 2) {
      throw new BadRequestException('Mỗi xe chỉ được gắn tối đa 2 tài xế');
    }
    const distinctDriverIds = body.driver_ids !== undefined ? [...new Set(body.driver_ids)] : undefined;
    if (distinctDriverIds && distinctDriverIds.length !== body.driver_ids!.length) {
      throw new BadRequestException('Không thể chọn trùng tài xế');
    }

    return this.dataSource.transaction(async (manager) => {
      const vRepo = manager.getRepository(Vehicle);
      if (body.plate !== undefined && body.plate.trim() !== vehicle.plate) {
        if (await vRepo.exist({ where: { plate: body.plate.trim() } })) throw new ConflictException('Biển số đã tồn tại');
        vehicle.plate = body.plate.trim();
      }
      if (body.capacity_m3 !== undefined) vehicle.capacityM3 = String(body.capacity_m3);
      if (body.capacity_kg !== undefined) vehicle.capacityKg = String(body.capacity_kg);
      if (body.delivery_type !== undefined) vehicle.deliveryType = body.delivery_type;
      if (body.active !== undefined) vehicle.active = body.active;
      await vRepo.save(vehicle);

      if (distinctDriverIds !== undefined) {
        await manager.query('DELETE FROM vehicle_driver WHERE vehicle_id = ?', [id]);
        if (distinctDriverIds.length > 0) {
          await manager.query('DELETE FROM vehicle_driver WHERE driver_id IN (?)', [distinctDriverIds]);
          for (const driverId of distinctDriverIds) {
            await manager.query('INSERT INTO vehicle_driver (vehicle_id, driver_id) VALUES (?, ?)', [id, driverId]);
          }
        }
      }

      const reloaded = await vRepo.findOne({ where: { id }, relations: ['drivers'] });
      return this.vehicleOut(reloaded!);
    });
  }

  private driverOut(driver: Driver, email?: string | null) {
    const vehicle = driver.vehicles && driver.vehicles.length > 0 ? driver.vehicles[0] : null;
    return {
      id: driver.id,
      name: driver.name,
      phone: driver.phone,
      email: email || null,
      active: driver.active,
      vehicle_id: vehicle?.id ?? null,
      vehicle_plate: vehicle?.plate ?? null,
    };
  }

  private vehicleOut(vehicle: Vehicle) {
    return {
      id: vehicle.id,
      plate: vehicle.plate,
      capacity_m3: Number(vehicle.capacityM3),
      capacity_kg: Number(vehicle.capacityKg),
      delivery_type: vehicle.deliveryType,
      active: vehicle.active,
      driver_ids: (vehicle.drivers || []).map((d) => d.id),
      drivers: (vehicle.drivers || []).map((d) => ({ id: d.id, name: d.name, phone: d.phone, active: d.active })),
    };
  }
}
