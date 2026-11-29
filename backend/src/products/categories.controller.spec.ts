import { CategoriesController } from './categories.controller';

describe('CategoriesController', () => {
  it('deletes products and their order items before deleting a category', async () => {
    const categories = { findOne: jest.fn().mockResolvedValue({ id: 'tivi', name: 'Tivi' }) };
    const productRepo = { find: jest.fn().mockResolvedValue([{ id: 4 }]), delete: jest.fn() };
    const orderItems = { delete: jest.fn() };
    const categoryRepo = { delete: jest.fn() };
    const dataSource = { transaction: jest.fn(async (callback: (manager: any) => unknown) => callback({ getRepository: (entity: { name: string }) => {
      if (entity.name === 'Product') return productRepo;
      if (entity.name === 'OrderItem') return orderItems;
      if (entity.name === 'Category') return categoryRepo;
      throw new Error('Unexpected repository');
    } })) };
    const controller = new CategoriesController(categories as never, {} as never, dataSource as never);
    await expect(controller.remove('tivi')).resolves.toEqual({ success: true, id: 'tivi', name: 'Tivi' });
    expect(orderItems.delete).toHaveBeenCalled();
    expect(productRepo.delete).toHaveBeenCalledWith([4]);
    expect(categoryRepo.delete).toHaveBeenCalledWith('tivi');
  });

  it('renames a category without changing its product code', async () => {
    const category = { id: 'tivi', name: 'Tivi' };
    const categories = { findOne: jest.fn().mockResolvedValueOnce(category).mockResolvedValueOnce(null), save: jest.fn(async (row) => row) };
    const controller = new CategoriesController(categories as never, {} as never, {} as never);
    await expect(controller.update('tivi', { name: '  TV  ' })).resolves.toEqual({ id: 'tivi', name: 'TV' });
  });
});
