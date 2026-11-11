

export default function createCounter() {
  let count = 0;
  let _ctx;

  return {
    render: {
      renderType: "Skia",
      renderCanvas(width, height) {
        const data = new Uint8ClampedArray(width * height * 4);
        const t = Math.min(count / 10, 1);
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            data[i]     = Math.floor((x / width) * 255);   // R: rojo horizontal
            data[i + 1] = Math.floor((y / height) * 255);  // G: verde vertical
            data[i + 2] = Math.floor(t * 255);             // B: cambia con count
            data[i + 3] = 255;
          }
        }
        return { data };
      }
    },
    onLoad(props, ctx) {
      count = props.count ?? 0;
      console.log(`[counter] onLoad count=${count}`);
      ctx.nodeApi?.updateTitle(`Counter (${count})`);
      _ctx = ctx;
    },
    listeners: {
      onPropertyChanges(name, value) {
        if (name === "count") {
          count = value;
          console.log(`[counter] count -> ${count}`);
        }
      },
      onMouseMove(x, y) {
        count = 10 - (y / 20) - (x / 20);
        _ctx.nodeApi?.invalidateRender();
      }
    },
    onDestroy() {
      console.log(`[counter] onDestroy final=${count}`);
      _ctx.nodeApi?.updateProperty('count', Math.floor(x));
    },
  };
}