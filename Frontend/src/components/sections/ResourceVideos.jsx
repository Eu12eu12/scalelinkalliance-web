// Videos section on the Resources page. Content lives in src/data/videos.js
import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { FaYoutube } from 'react-icons/fa';
import { getReleasedVideos } from '../../data/videos';

const ResourceVideos = () => {
  const listRef = useRef(null);
  const videos = getReleasedVideos();
  if (videos.length === 0) return null;

  // Only one video plays at a time
  const pauseOthers = ({ currentTarget }) => {
    listRef.current?.querySelectorAll('video').forEach((player) => {
      if (player !== currentTarget) player.pause();
    });
  };

  return (
    <section id="videos" aria-labelledby="videos-heading" className="py-12 md:py-16 bg-slate-50 scroll-mt-24">
      <div className="container mx-auto px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 id="videos-heading" className="text-3xl font-bold text-gray-900 mb-3">Videos</h2>
            <p className="text-gray-600">Short, practical advice for contractors and small businesses.</p>
          </div>

          <ul ref={listRef} className="flex flex-wrap justify-center gap-8">
            {videos.map((video) => (
              <li key={video.id} className="w-full max-w-sm md:w-[calc(50%-1rem)] lg:w-[calc(33.333%-1.34rem)] bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
                <video
                  controls
                  playsInline
                  preload="none"
                  poster={`/videos/resources/${video.id}.webp`}
                  aria-label={video.title}
                  onPlay={pauseOthers}
                  className="w-full aspect-[4/5] bg-[#071330]"
                >
                  <source src={`/videos/resources/${video.id}.mp4`} type="video/mp4" />
                </video>

                <div className="p-6 flex flex-col grow">
                  <p className="text-sm text-gray-500 mb-2">Video · {video.length}</p>
                  <h3 className="text-lg font-bold text-gray-900 mb-2 leading-snug">{video.title}</h3>
                  <p className="text-gray-600 mb-5">{video.description}</p>

                  <div className="mt-auto">
                    <Link to={video.cta.to} className="block w-full px-5 py-3 bg-[#18264A] hover:bg-[#101c38] text-white font-bold rounded-xl text-center transition-colors">
                      {video.cta.label}
                    </Link>
                    <a
                      href={`https://www.youtube.com/shorts/${video.youtubeId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 flex items-center justify-center gap-2 py-2 text-sm font-semibold text-gray-700 hover:text-[#18264A]"
                    >
                      <FaYoutube className="text-red-600 text-lg" /> Watch on YouTube
                    </a>
                    <details className="mt-2 border-t border-gray-100 pt-3 text-sm text-gray-700">
                      <summary className="cursor-pointer font-semibold">Read the transcript</summary>
                      <div className="mt-3 space-y-2">
                        {video.transcript.map((line) => <p key={line}>{line}</p>)}
                      </div>
                    </details>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};

export default ResourceVideos;
