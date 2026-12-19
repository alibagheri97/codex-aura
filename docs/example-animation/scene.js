Aura.register('calm-orbit', ({ ctx }) => ({
  draw({ width: w, height: h, time, settings, small }) {
    ctx.fillStyle = '#08131f';
    ctx.fillRect(0, 0, w, h);
    const x = w * (0.5 + Math.cos(time * 0.18) * 0.22);
    const y = h * (0.4 + Math.sin(time * 0.18) * 0.14);
    const radius = Math.min(w, h) * 0.28;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(165,227,214,${settings.brightness * 0.6})`);
    glow.addColorStop(0.25, 'rgba(120,190,215,0.12)');
    glow.addColorStop(1, 'rgba(120,190,215,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}));
