/**
 * Stickers — Data registry for all sticker categories
 * Used by the Stamp/Sticker tool
 */
window.Stickers = (function () {
  'use strict';

  const categories = {
    animals: {
      label: '🐾 Animals',
      items: [
        { emoji: '🐱', name: 'Cat' },
        { emoji: '🐶', name: 'Dog' },
        { emoji: '🐰', name: 'Bunny' },
        { emoji: '🦋', name: 'Butterfly' },
        { emoji: '🦄', name: 'Unicorn' },
        { emoji: '🦕', name: 'Dinosaur' },
        { emoji: '🐸', name: 'Frog' },
        { emoji: '🐥', name: 'Chick' }
      ]
    },
    nature: {
      label: '🌿 Nature',
      items: [
        { emoji: '☀️', name: 'Sun' },
        { emoji: '🌙', name: 'Moon' },
        { emoji: '⭐', name: 'Star' },
        { emoji: '☁️', name: 'Cloud' },
        { emoji: '🌸', name: 'Flower' },
        { emoji: '🌲', name: 'Tree' },
        { emoji: '🌈', name: 'Rainbow' },
        { emoji: '🍃', name: 'Leaf' }
      ]
    },
    shapes: {
      label: '💎 Shapes',
      items: [
        { emoji: '❤️', name: 'Heart' },
        { emoji: '⭐', name: 'Star' },
        { emoji: '⚡', name: 'Lightning' },
        { emoji: '👑', name: 'Crown' },
        { emoji: '💎', name: 'Gem' },
        { emoji: '🔥', name: 'Fire' },
        { emoji: '💫', name: 'Sparkle' }
      ]
    },
    emojis: {
      label: '😊 Emojis',
      items: [
        { emoji: '😊', name: 'Smile' },
        { emoji: '😂', name: 'Laugh' },
        { emoji: '🤪', name: 'Silly' },
        { emoji: '😍', name: 'Love' },
        { emoji: '🤩', name: 'Star Eyes' },
        { emoji: '😎', name: 'Cool' },
        { emoji: '🥳', name: 'Party' }
      ]
    },
    fantasy: {
      label: '🧚 Fantasy',
      items: [
        { emoji: '🏰', name: 'Castle' },
        { emoji: '🐉', name: 'Dragon' },
        { emoji: '🧙', name: 'Wizard' },
        { emoji: '🧚', name: 'Fairy' },
        { emoji: '🗡️', name: 'Sword' },
        { emoji: '🔮', name: 'Crystal Ball' },
        { emoji: '🪄', name: 'Magic Wand' }
      ]
    },
    space: {
      label: '🚀 Space',
      items: [
        { emoji: '🚀', name: 'Rocket' },
        { emoji: '🪐', name: 'Planet' },
        { emoji: '👽', name: 'Alien' },
        { emoji: '👩‍🚀', name: 'Astronaut' },
        { emoji: '🌍', name: 'Earth' },
        { emoji: '🛸', name: 'UFO' },
        { emoji: '☄️', name: 'Comet' }
      ]
    },
    food: {
      label: '🍕 Food',
      items: [
        { emoji: '🍦', name: 'Ice Cream' },
        { emoji: '🍕', name: 'Pizza' },
        { emoji: '🧁', name: 'Cupcake' },
        { emoji: '🍎', name: 'Apple' },
        { emoji: '🍓', name: 'Strawberry' },
        { emoji: '🍩', name: 'Donut' },
        { emoji: '🍪', name: 'Cookie' }
      ]
    }
  };

  function getCategories() {
    return categories;
  }

  function getCategoryNames() {
    return Object.keys(categories);
  }

  function getCategory(name) {
    return categories[name] || null;
  }

  return {
    getCategories,
    getCategoryNames,
    getCategory
  };
})();
