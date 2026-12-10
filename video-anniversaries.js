(() => {
  const japanCalendar = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });

  function collect(videos, now = new Date()) {
    const today = Object.fromEntries(japanCalendar.formatToParts(now)
      .map(({ type, value }) => [type, value]));
    const posts = new Map();

    for (const video of videos) {
      const date = String(video['公開日'] || video['公開月'] || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.slice(5) !== `${today.month}-${today.day}`) continue;
      const years = Number(today.year) - Number(date.slice(0, 4));
      const platform = video._platform;
      const rawId = String(video.videoId || '').trim();
      const id = platform === 'tiktok' ? (rawId.match(/\/video\/(\d+)/)?.[1] || rawId) : rawId;
      if (years < 1 || !id || !['youtube', 'tiktok'].includes(platform)) continue;

      const key = `${platform}:${id}`;
      if (!posts.has(key)) posts.set(key, { id, years, videos: [], isSongStream: false });
      const post = posts.get(key);
      post.videos.push(video);
      if (video._types.includes('歌枠')) post.isSongStream = true;
    }

    return [...posts.values()].sort((a, b) => a.years - b.years).map(post => {
      post.videos.sort((a, b) => a._startSeconds - b._startSeconds);
      return { ...post, video: post.videos[0] };
    });
  }

  window.VideoAnniversaries = Object.freeze({ collect });
})();
