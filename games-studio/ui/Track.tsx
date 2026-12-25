"use client";
import { useEffect, useRef } from "react";
export default function Track({
  ratio,
  label,
}: {
  ratio: number;
  label: string;
}) {
  const node = useRef<HTMLDivElement>(null),
    last = useRef(0);
  useEffect(() => {
    let disposed = false,
      game: import("phaser").Game | undefined;
    import("phaser").then(({ default: P }) => {
      if (disposed || !node.current) return;
      game = new P.Game({
        type: P.CANVAS,
        width: 680,
        height: 155,
        parent: node.current,
        backgroundColor: "#d9eee2",
        banner: false,
        audio: { noAudio: true },
        scene: {
          create(this: import("phaser").Scene) {
            const g = this.add.graphics();
            g.fillStyle(0x414c5f);
            g.fillRoundedRect(14, 72, 652, 70, 24);
            g.fillStyle(0xffffff);
            for (let i = 26; i < 650; i += 36) g.fillRect(i, 106, 17, 3);
            for (let i = 0; i < 6; i++)
              for (let j = 0; j < 2; j++) {
                g.fillStyle((i + j) % 2 ? 0x18202d : 0xffffff);
                g.fillRect(616 + j * 10, 77 + i * 10, 10, 10);
              }
            const car = this.add.container(61 + last.current * 543, 108),
              b = this.add.graphics();
            b.fillStyle(0x171f32);
            for (let x of [-21, 19])
              for (let y of [-19, 12]) b.fillRoundedRect(x - 7, y, 15, 8, 3);
            b.fillStyle(0xdb6329);
            b.fillRoundedRect(-36, -16, 72, 32, 10);
            b.fillStyle(0xffdca6);
            b.fillRoundedRect(-21, -13, 36, 26, 6);
            b.fillStyle(0x25334c);
            b.fillRoundedRect(4, -12, 10, 24, 3);
            car.add(b);
            this.tweens.add({
              targets: car,
              x: 61 + ratio * 543,
              duration: matchMedia("(prefers-reduced-motion: reduce)").matches
                ? 0
                : 600,
              ease: "Sine.easeInOut",
            });
            last.current = ratio;
            const canvas = this.textures.createCanvas("arabic", 670, 64);
            if (canvas) {
              const ctx = canvas.context;
              ctx.direction = "rtl";
              ctx.font = "bold 32px Arial";
              ctx.textAlign = "center";
              ctx.fillStyle = "#203534";
              ctx.fillText(label, 335, 43, 645);
              canvas.refresh();
              this.add.image(340, 31, "arabic");
            }
          },
        },
      });
    });
    return () => {
      disposed = true;
      game?.destroy(true);
    };
  }, [ratio, label]);
  return <div ref={node} className="track" aria-label={label} />;
}
