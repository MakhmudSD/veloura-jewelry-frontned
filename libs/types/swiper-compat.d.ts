// Swiper 8 ships declarations, but its root package export does not expose
// them when TypeScript uses the modern bundler resolution required by Next 16.
// Use Swiper's actual exported types; no runtime aliases or untyped shims.
declare module 'swiper' {
  const Swiper: typeof import('swiper/types').Swiper;
  const Autoplay: import('swiper/types').SwiperModule;
  const Navigation: import('swiper/types').SwiperModule;
  const Pagination: import('swiper/types').SwiperModule;
  export default Swiper;
  export { Swiper, Autoplay, Navigation, Pagination };
}
