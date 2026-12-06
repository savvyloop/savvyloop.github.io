/**
 * Personal Portfolio - Interactive JavaScript
 * Handles theme toggling and smooth scrolling
 * Inspired by dillionverma/portfolio design
 */

(function() {
    'use strict';

    // Theme Management
    const ThemeManager = {
        STORAGE_KEY: 'theme-preference',

        init() {
            this.themeToggle = document.getElementById('themeToggle');
            if (!this.themeToggle) return;

            // Set initial theme
            this.setTheme(this.getPreference());

            // Listen for toggle clicks
            this.themeToggle.addEventListener('click', () => {
                const currentTheme = document.documentElement.getAttribute('data-theme');
                const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
                this.setTheme(newTheme);
            });

            // Listen for system preference changes
            this.mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
            this.mediaQuery.addEventListener('change', (e) => {
                if (!localStorage.getItem(this.STORAGE_KEY)) {
                    this.setTheme(e.matches ? 'dark' : 'light');
                }
            });
        },

        getPreference() {
            const stored = localStorage.getItem(this.STORAGE_KEY);
            if (stored) return stored;

            return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        },

        setTheme(theme) {
            document.documentElement.setAttribute('data-theme', theme);
            localStorage.setItem(this.STORAGE_KEY, theme);

            // Update aria-label for accessibility
            if (this.themeToggle) {
                this.themeToggle.setAttribute(
                    'aria-label',
                    `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`
                );
            }
        }
    };

    // Smooth scroll for anchor links
    const SmoothScroll = {
        init() {
            document.querySelectorAll('a[href^="#"]').forEach(anchor => {
                anchor.addEventListener('click', (e) => {
                    const targetId = anchor.getAttribute('href');
                    if (targetId === '#') return;

                    const target = document.querySelector(targetId);
                    if (target) {
                        e.preventDefault();
                        target.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start'
                        });
                    }
                });
            });
        }
    };

    // Magnified Dock Effect (inspired by BuildUI/macOS)
    const MagnifiedDock = {
        // Configuration matching BuildUI values
        SCALE: 1.2,          // Minimal icon scale factor (was 2)
        DISTANCE: 140,       // Pixel radius of effect
        BASE_SIZE: 48,       // Base item size in px (3rem)
        MAX_SIZE: 80,        // Max item size when magnified (reduced)

        init() {
            // Skip on touch devices
            if ('ontouchstart' in window || navigator.maxTouchPoints > 0) return;

            this.dockContainers = document.querySelectorAll('nav.dock .dock-container');
            if (!this.dockContainers.length) return;

            this.dockContainers.forEach(container => {
                this.setupDock(container);
            });
        },

        setupDock(container) {
            const items = container.querySelectorAll('.dock-item');
            let mouseX = -Infinity;

            // Mouse move handler
            container.addEventListener('mousemove', (e) => {
                const rect = container.getBoundingClientRect();
                mouseX = e.clientX - rect.left;
                this.updateItems(items, mouseX, container);
            });

            // Mouse leave - reset all items
            container.addEventListener('mouseleave', () => {
                mouseX = -Infinity;
                items.forEach(item => {
                    item.style.setProperty('--scale', 1);
                    item.style.setProperty('--width', `${this.BASE_SIZE}px`);
                });
            });

            // Click bounce animation
            items.forEach(item => {
                item.addEventListener('click', () => {
                    item.classList.remove('bouncing');
                    // Trigger reflow
                    item.offsetHeight;
                    item.classList.add('bouncing');
                });

                item.addEventListener('animationend', () => {
                    item.classList.remove('bouncing');
                });
            });
        },

        updateItems(items, mouseX, container) {
            items.forEach(item => {
                // Skip separators
                if (item.classList.contains('dock-separator')) return;

                const rect = item.getBoundingClientRect();
                const containerRect = container.getBoundingClientRect();
                
                // Calculate item center relative to container
                const itemCenterX = rect.left - containerRect.left + rect.width / 2;
                
                // Distance from mouse to item center
                const distance = Math.abs(mouseX - itemCenterX);

                // Calculate scale based on distance
                const scale = this.calculateScale(distance);
                
                // Calculate new width (item expands to push neighbors)
                const newWidth = this.BASE_SIZE + (this.MAX_SIZE - this.BASE_SIZE) * ((scale - 1) / (this.SCALE - 1));

                item.style.setProperty('--scale', scale);
                item.style.setProperty('--width', `${newWidth}px`);
            });
        },

        calculateScale(distance) {
            if (distance >= this.DISTANCE) return 1;
            
            // Smooth interpolation using cosine for natural feel
            const ratio = distance / this.DISTANCE;
            const smoothRatio = 0.5 * (1 + Math.cos(Math.PI * ratio));
            
            return 1 + (this.SCALE - 1) * smoothRatio;
        }
    };

    // Initialize everything when DOM is ready
    document.addEventListener('DOMContentLoaded', () => {
        ThemeManager.init();
        SmoothScroll.init();
        MagnifiedDock.init();
    });

})();
