// Mobile navigation toggle
const toggle = document.querySelector('.nav-toggle');
const nav = document.getElementById('site-nav');

function setNav(open) {
  nav.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
}

toggle.addEventListener('click', () => setNav(!nav.classList.contains('open')));
nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setNav(false)));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setNav(false); });

// Header border once the page is scrolled
const header = document.querySelector('.site-header');
const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 8);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Highlight the nav link of the section in view
const links = [...nav.querySelectorAll('a[href^="#"]')];
const sectionObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    links.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === `#${entry.target.id}`));
  });
}, { rootMargin: '-45% 0px -50% 0px' });
document.querySelectorAll('main section[id]').forEach((s) => sectionObserver.observe(s));

// Fade-in on scroll
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });
document.querySelectorAll('.section-title, .about-body, .card, .skill-group, .contact-links').forEach((el) => {
  el.classList.add('reveal');
  revealObserver.observe(el);
});

// Award certificate lightbox
const lightbox = document.querySelector('.lightbox');
const lightboxImg = lightbox.querySelector('.lightbox-img');
document.querySelectorAll('.award-thumb, .award-strip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const img = btn.querySelector('img');
    lightboxImg.src = img.src;
    lightboxImg.alt = img.alt;
    lightbox.showModal();
  });
});
lightbox.querySelector('.lightbox-close').addEventListener('click', () => lightbox.close());
// Click on the dimmed area (outside the image) closes it; Esc is handled by <dialog>
lightbox.addEventListener('click', (e) => { if (e.target === lightbox) lightbox.close(); });

// 숫자 요약: 프로젝트 수는 실제 카드 수로 계산
const projectCards = [...document.querySelectorAll('.project-card')];
const countEl = document.getElementById('project-count');
if (countEl) countEl.textContent = String(projectCards.length);

// 분야 필터
const filterButtons = [...document.querySelectorAll('.filter-btn')];
const moreTitle = document.getElementById('more-projects');
const moreGrid = document.querySelector('.more-grid');
const emptyMsg = document.querySelector('.filter-empty');
filterButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const f = btn.dataset.filter;
    filterButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    projectCards.forEach((card) => {
      card.hidden = f !== 'all' && !card.dataset.cats.split(' ').includes(f);
      if (!card.hidden) card.classList.add('visible'); // 숨겨졌던 카드도 페이드인 상태로
    });
    const moreVisible = moreGrid && [...moreGrid.children].some((c) => !c.hidden);
    if (moreTitle) moreTitle.hidden = !moreVisible;
    if (emptyMsg) emptyMsg.hidden = projectCards.some((c) => !c.hidden);
  });
});

document.getElementById('year').textContent = new Date().getFullYear();
