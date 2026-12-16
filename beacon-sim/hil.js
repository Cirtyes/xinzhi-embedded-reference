'use strict';
// ASCII request/reply, lockstep: no virtual time is advanced while the board is thinking.
const HIL = (() => {
  function wrap(body) {
    let crc = 0;
    for (const c of body) crc ^= c.charCodeAt(0);
    return body + '*' + crc.toString(16).padStart(2, '0') + '\n';
  }
  function unpack(line) {
    const text = line.trimEnd(),
      body = text.split('*')[0];
    if (wrap(body).trimEnd() !== text) return null;
    return body.split(',');
  }
  function request(id, o) {
    return wrap(
      [
        'S',
        id,
        o.tick,
        o.age,
        Math.round(o.travel * 1e6),
        Math.round(o.speed * 1000),
        Math.round(o.gain * 1000),
        ...o.enc,
        ...o.imu.map((v) => Math.round(v * 1000)),
        o.spots.length,
        ...o.spots.flatMap((s) => [Math.round(s.u * 100), Math.round(s.v * 100), s.area]),
      ].join(','),
    );
  }
  function parse(line, id, limit) {
    const f = unpack(line);
    if (
      !f ||
      f.length !== 4 ||
      f[0] !== 'C' ||
      f[1] !== String(id) ||
      !f.slice(2).every((v) => /^-?\d{1,5}$/.test(v))
    )
      return null;
    const v = Number(f[2]) / 1000,
      w = Number(f[3]) / 1000;
    return Math.abs(v) <= limit + 1e-6 && Math.abs(w) <= 3 ? [v, w] : null;
  }
  class Link {
    constructor(port) {
      this.port = port;
      this.id = 0;
      this.closed = false;
      this.pending = null;
      this.errors = 0;
    }
    async start() {
      await this.port.open({ baudRate: 921600 });
      this.writer = this.port.writable.getWriter();
      this.reader = this.port.readable.getReader();
      this.task = this.read();
    }
    async read() {
      let buffer = '';
      const decoder = new TextDecoder();
      try {
        while (!this.closed) {
          const { value, done } = await this.reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let pos;
          while ((pos = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, pos);
            buffer = buffer.slice(pos + 1);
            const p = this.pending;
            if (!p) continue;
            const cmd = parse(line, p.id, p.limit);
            if (cmd) p.resolve(cmd);
            else this.errors++;
          }
          if (buffer.length > 512) {
            this.errors++;
            buffer = '';
          }
        }
      } catch (e) {
        this.failure = e;
      } finally {
        this.closed = true;
        this.pending?.reject(Error('串口已断开'));
        this.reader.releaseLock();
      }
    }
    async exchange(o) {
      if (this.closed || this.pending) throw Error('串口不可用或忙');
      const id = ++this.id;
      const reply = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('主控应答超时')), 500);
        this.pending = { id, limit: o.speed, resolve, reject, timer };
      });
      try {
        const written = this.writer.write(new TextEncoder().encode(request(id, o)));
        written.catch((e) => this.pending?.id === id && this.pending.reject(e));
        return await reply;
      } finally {
        clearTimeout(this.pending.timer);
        this.pending = null;
      }
    }
    async close() {
      this.closed = true;
      this.pending?.reject(Error('串口已关闭'));
      try {
        await this.reader?.cancel();
      } catch {}
      await this.task;
      if (this.writer) {
        try {
          await this.writer.abort();
        } catch {}
        this.writer.releaseLock();
      }
      try {
        await this.port.close();
      } catch {}
    }
  }
  return { wrap, unpack, request, parse, Link };
})();
if (typeof module !== 'undefined') module.exports = HIL;
