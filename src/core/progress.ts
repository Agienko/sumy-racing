/** Розміри файлів public/city у байтах, підставляє vite.config.ts */
declare const __CITY_SIZES__: Record<string, number>;

/** Частка смуги для завантаження файлів; решта лишається на підготовку шейдерів перед першим кадром */
const FILES = 0.95;

/** Рахує завантажені байти міста до першого кадру гри. Частка ніколи не зменшується. */
class Progress {
  private total = 0; private got = 0; private share = 0;
  private show: ((share: number) => void) | null = null;

  /** Почати показ: спершу чекаємо на всі файли, крім блоків міста */
  start(show: (share: number) => void): void {
    this.show = show;
    for (const [name, size] of Object.entries(__CITY_SIZES__)) if (!/^t\d/.test(name)) this.total += size;
  }

  /** Додати блоки, що потрібні на старті */
  expectTiles(keys: readonly string[]): void {
    for (const [name, size] of Object.entries(__CITY_SIZES__)) if (keys.some((k) => name.startsWith(`t${k}.`) || name.startsWith(`t${k}_`))) this.total += size;
  }

  add(bytes: number): void {
    if (!this.show || !this.total) return;
    this.got += bytes;
    this.share = Math.max(this.share, Math.min(1, this.got / this.total) * FILES);
    this.show(this.share);
  }

  /** Файл, який вантажить сам рушій: відомо лише, що він готовий */
  file(name: string): void { this.add(__CITY_SIZES__[name] ?? 0); }

  /** Далі блоки довантажуються під час їзди, їх не показуємо */
  stop(): void { this.show = null; }
}

export const progress = new Progress();
