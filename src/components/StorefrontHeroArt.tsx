import Image from "next/image";

export default function StorefrontHeroArt({ images, wholesale = false }: { images: string[]; wholesale?: boolean }) {
  if (!images.length) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-[38%] sm:w-[44%]">
      <div className={`absolute inset-x-0 bottom-[8%] h-[37%] rounded-[50%] shadow-2xl ${wholesale ? "bg-amber-200/90" : "bg-blue-100/85"}`} />
      <div className="absolute inset-x-0 bottom-[18%] flex h-[68%] items-end justify-center px-2 sm:px-7">
        {images.map((image, index) => (
          <div key={image} className={`relative -mx-1 w-[40%] rounded-2xl bg-white/90 shadow-xl ring-1 ring-white/35 sm:-mx-2 ${index === 1 ? "z-10 h-full" : "h-3/4"} ${index === 2 ? "hidden sm:block" : ""}`}>
            <Image src={image} alt="" fill unoptimized sizes="(max-width: 640px) 25vw, 180px" className="object-contain p-1.5 sm:p-3" />
          </div>
        ))}
      </div>
    </div>
  );
}
