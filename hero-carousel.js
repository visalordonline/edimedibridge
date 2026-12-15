const carousel = document.querySelector("#hero-carousel");

if (carousel) {
  const stage = carousel.querySelector(".hero-carousel-stage");
  const dots = carousel.querySelector(".hero-carousel-dots");
  const previousButton = carousel.querySelector(".hero-carousel-previous");
  const nextButton = carousel.querySelector(".hero-carousel-next");
  const bannerSlide = {
    src: "banner.jpeg",
    alt: "EDI MediBridge healthcare access and support"
  };
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let slides = [bannerSlide];
  let activeIndex = 0;
  let autoplayTimer = null;
  let paused = false;

  function stopAutoplay() {
    window.clearInterval(autoplayTimer);
    autoplayTimer = null;
  }

  function startAutoplay() {
    stopAutoplay();
    if (paused || reducedMotion.matches || slides.length < 2) return;
    autoplayTimer = window.setInterval(() => showSlide(activeIndex + 1), 6000);
  }

  function showSlide(index) {
    activeIndex = (index + slides.length) % slides.length;
    Array.from(stage.children).forEach((slide, slideIndex) => {
      const active = slideIndex === activeIndex;
      slide.classList.toggle("is-active", active);
      slide.setAttribute("aria-hidden", String(!active));
    });
    Array.from(dots.children).forEach((dot, dotIndex) => {
      dot.setAttribute("aria-current", String(dotIndex === activeIndex));
    });
  }

  function renderSlides(nextSlides) {
    slides = nextSlides;
    activeIndex = 0;
    stage.replaceChildren();
    dots.replaceChildren();

    slides.forEach((slide, index) => {
      const frame = document.createElement("figure");
      frame.className = `hero-slide${index === 0 ? " is-active" : ""}`;
      frame.setAttribute("role", "group");
      frame.setAttribute("aria-roledescription", "slide");
      frame.setAttribute("aria-label", `${index + 1} of ${slides.length}: ${slide.alt}`);
      frame.setAttribute("aria-hidden", String(index !== activeIndex));

      const image = document.createElement("img");
      image.src = slide.src;
      image.alt = slide.alt;
      image.loading = index === 0 ? "eager" : "lazy";
      image.addEventListener("error", () => {
        if (slide.src === bannerSlide.src) {
          console.error("The hero banner image could not be loaded:", slide.src);
          return;
        }
        console.warn("A featured product image could not be loaded:", slide.src);
        renderSlides(slides.filter((candidate) => candidate.src !== slide.src));
      }, { once: true });
      frame.append(image);
      stage.append(frame);

      const dot = document.createElement("button");
      dot.className = "hero-carousel-dot";
      dot.type = "button";
      dot.setAttribute("aria-label", `Show image ${index + 1}: ${slide.alt}`);
      dot.setAttribute("aria-current", String(index === activeIndex));
      dot.addEventListener("click", () => {
        showSlide(index);
        startAutoplay();
      });
      dots.append(dot);
    });

    const hasMultipleSlides = slides.length > 1;
    previousButton.hidden = !hasMultipleSlides;
    nextButton.hidden = !hasMultipleSlides;
    dots.hidden = !hasMultipleSlides;
    startAutoplay();
  }

  function updateProductSlides(products) {
    const productSlides = [];
    const seenSources = new Set([bannerSlide.src]);

    products.forEach((product) => {
      if (productSlides.length >= 5 || !product ||
          typeof product.imageUrl !== "string" || product.imageUrl.trim() === "" ||
          typeof product.name !== "string") return;
      let imageUrl;
      try {
        imageUrl = new URL(product.imageUrl, window.location.href);
      } catch (error) {
        console.warn("A product image URL could not be used in the hero carousel:", error);
        return;
      }
      if (imageUrl.protocol !== "https:") {
        console.warn("Skipping a featured product image that does not use HTTPS:", imageUrl.href);
        return;
      }
      if (seenSources.has(imageUrl.href)) return;
      seenSources.add(imageUrl.href);
      productSlides.push({ src: imageUrl.href, alt: product.name });
    });

    renderSlides([bannerSlide, ...productSlides]);
  }

  previousButton.addEventListener("click", () => {
    showSlide(activeIndex - 1);
    startAutoplay();
  });
  nextButton.addEventListener("click", () => {
    showSlide(activeIndex + 1);
    startAutoplay();
  });
  carousel.addEventListener("pointerenter", () => {
    paused = true;
    stopAutoplay();
  });
  carousel.addEventListener("pointerleave", () => {
    paused = false;
    startAutoplay();
  });
  carousel.addEventListener("focusin", () => {
    paused = true;
    stopAutoplay();
  });
  carousel.addEventListener("focusout", (event) => {
    if (!carousel.contains(event.relatedTarget)) {
      paused = false;
      startAutoplay();
    }
  });
  carousel.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      showSlide(activeIndex - 1);
      startAutoplay();
    } else if (event.key === "ArrowRight") {
      showSlide(activeIndex + 1);
      startAutoplay();
    }
  });
  window.addEventListener("edi-catalog-updated", (event) => {
    if (event.detail && Array.isArray(event.detail.products)) {
      updateProductSlides(event.detail.products);
    }
  });

  renderSlides([bannerSlide]);
}
