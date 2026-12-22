import { TEXT_SIZE_STORAGE_KEY, TextSizeService } from './text-size.service';

describe('TextSizeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.style.removeProperty('zoom');
  });

  it('steps up and down within 90-130 and saves the choice', () => {
    const service = new TextSizeService();
    expect(service.percent).toBe(100);
    service.increase();
    expect(service.percent).toBe(110);
    expect(localStorage.getItem(TEXT_SIZE_STORAGE_KEY)).toBe('110');
    service.reset();
    expect(service.percent).toBe(100);
    service.decrease();
    service.decrease();
    expect(service.percent).toBe(90);
    expect(service.canDecrease).toBeFalse();
    service.increase(); service.increase(); service.increase(); service.increase(); service.increase();
    expect(service.percent).toBe(130);
    expect(service.canIncrease).toBeFalse();
  });

  it('restores the saved size', () => {
    localStorage.setItem(TEXT_SIZE_STORAGE_KEY, '120');
    expect(new TextSizeService().percent).toBe(120);
  });
});
