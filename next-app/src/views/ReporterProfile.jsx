'use client';
import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { FaFacebookF, FaYoutube, FaInstagram } from 'react-icons/fa6';

export default function ReporterProfile({ 
    initialNews = null, 
    initialProfile = null, 
    initialLatestNews = null,
    name: propName = '' 
}) {
    const params = useParams();
    const name = propName || params?.name || '';
    
    const [newsData, setNewsData] = useState(initialNews || []);
    const [latestNewsData, setLatestNewsData] = useState(initialLatestNews || []);
    const [loading, setLoading] = useState(!initialNews);
    const [profileImage, setProfileImage] = useState(initialProfile?.profileImage || '');
    const [profileEmail, setProfileEmail] = useState(initialProfile?.email || '');
    const [profilePhone, setProfilePhone] = useState(initialProfile?.phone || '');

    const displayName = newsData.length > 0 && newsData[0].author 
        ? newsData[0].author 
        : (name ? decodeURIComponent(name).replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) : 'Reporter');
    
    // Bio built from real data (role, article count, main beats) instead of one generic line for everyone
    const CATEGORY_HI = { punjab: 'पंजाब', haryana: 'हरियाणा', delhi: 'दिल्ली', national: 'देश', international: 'दुनिया', sports: 'खेल', entertainment: 'मनोरंजन', business: 'बिजनेस', technology: 'टेक्नोलॉजी', lifestyle: 'लाइफस्टाइल', religion: 'धर्म', education: 'शिक्षा', jobs: 'नौकरी' };
    const beatCounts = {};
    newsData.forEach(n => (n.category || []).forEach(c => { if (CATEGORY_HI[c]) beatCounts[c] = (beatCounts[c] || 0) + 1; }));
    const topBeats = Object.entries(beatCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => CATEGORY_HI[c]);
    const role = initialProfile?.designation && initialProfile.designation !== 'Content Writer' ? initialProfile.designation : 'रिपोर्टर';
    const authorBio = `${displayName} HBN News 24 में ${role} हैं।` +
        (newsData.length ? ` यहां अब तक उनकी ${newsData.length}${newsData.length >= 60 ? '+' : ''} खबरें प्रकाशित हुई हैं` + (topBeats.length ? `, ज्यादातर ${topBeats.join(', ')} से जुड़ी।` : '।') : '') +
        ` हर खबर हमारी संपादकीय नीति और फैक्ट-चेक नियमों के तहत प्रकाशित होती है।`;
    
    const getInitials = (fullName) => {
        if (!fullName) return 'R';
        const names = fullName.trim().split(' ');
        if (names.length === 1) return names[0].charAt(0).toUpperCase();
        return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
    };

    useEffect(() => {
        // If initial data was provided by Server Component, skip client fetch
        if (initialNews && initialProfile && initialLatestNews) {
            return;
        }

        const fetchNews = async () => {
            try {
                // Fetch in parallel
                const [profileRes, authorRes, allRes] = await Promise.allSettled([
                    fetch(`/api/auth/profile/${encodeURIComponent(name)}`),
                    fetch(`/api/news/author/${encodeURIComponent(name)}`),
                    fetch(`/api/news?limit=15`)
                ]);

                if (profileRes.status === 'fulfilled' && profileRes.value.ok) {
                    const profileData = await profileRes.value.json();
                    if (profileData.profileImage) setProfileImage(profileData.profileImage);
                    if (profileData.email) setProfileEmail(profileData.email);
                    if (profileData.phone) setProfilePhone(profileData.phone);
                }

                if (authorRes.status === 'fulfilled' && authorRes.value.ok) {
                    const authorData = await authorRes.value.json();
                    setNewsData(Array.isArray(authorData) ? authorData : []);
                }

                if (allRes.status === 'fulfilled' && allRes.value.ok) {
                    const allData = await allRes.value.json();
                    setLatestNewsData(Array.isArray(allData) ? allData : []);
                }
            } catch (error) {
                console.error("Error fetching reporter data:", error);
            } finally {
                setLoading(false);
            }
        };

        if (name) {
            fetchNews();
        }
    }, [name, initialNews, initialProfile, initialLatestNews]);

    if (loading) {
        return (
            <div className="w-full min-h-[70vh] flex flex-col items-center justify-center gap-3">
                <div className="w-10 h-10 border-4 border-gray-200 border-t-[#da0000] rounded-full animate-spin"></div>
                <div className="text-sm font-semibold text-gray-500">Loading Profile...</div>
            </div>
        );
    }

    return (
        <div className="w-full min-h-screen bg-[#f3f4f6]">
            {/* Author Header Banner */}
            <div className="w-full bg-white border-b border-gray-200 py-10 px-4">
                <div className="max-w-[1270px] mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
                    {/* Left: Author Info */}
                    <div className="flex items-center gap-6 w-full md:w-auto">
                        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#cc0000] flex items-center justify-center shadow-md flex-shrink-0 overflow-hidden border-2 border-white">
                            {profileImage ? (
                                <img src={profileImage} alt={displayName} className="w-full h-full object-cover" />
                            ) : (
                                <span className="text-white text-3xl sm:text-4xl font-semibold tracking-wider">{getInitials(displayName)}</span>
                            )}
                        </div>
                        <div className="flex flex-col">
                            <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-2">{displayName}</h1>
                            <p className="text-gray-600 text-sm sm:text-base leading-relaxed max-w-3xl">
                                {authorBio}
                            </p>
                        </div>
                    </div>
                    {/* Right: Social Links */}
                    <div className="flex items-center gap-4 mt-2 md:mt-0 w-full md:w-auto md:justify-end pl-[120px] md:pl-0">
                        <a href="https://www.youtube.com/@hbnnews24x7" target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-full bg-[#FF0000] flex items-center justify-center text-white cursor-pointer hover:bg-red-700 shadow-sm transition-colors">
                            <FaYoutube size={20} />
                        </a>
                        <a href="https://www.facebook.com/HBNNews24" target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-full bg-[#1877F2] flex items-center justify-center text-white cursor-pointer hover:bg-blue-700 shadow-sm transition-colors">
                            <FaFacebookF size={18} />
                        </a>
                        <a href="https://www.instagram.com/hbnnews24/" target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#f09433] via-[#e6683c] to-[#bc1888] flex items-center justify-center text-white cursor-pointer hover:opacity-90 shadow-sm transition-opacity">
                            <FaInstagram size={20} />
                        </a>
                    </div>
                </div>
            </div>

            {/* Articles Section */}
            <div className="w-full max-w-[1270px] mx-auto px-4 py-8 md:py-12">
                <div className="flex flex-col lg:flex-row gap-8">
                    {/* Left Main Content */}
                    <div className="w-full lg:w-[70%]">
                        <div className="flex items-center gap-2 mb-6 border-b-[2px] border-gray-100 pb-2">
                            <div className="w-0 h-0 border-t-[10px] border-t-[#d91f26] border-l-[10px] border-l-transparent"></div>
                            <h2 className="text-[20px] font-black text-black uppercase tracking-wide">Articles by {displayName}</h2>
                        </div>

                        {newsData.length === 0 ? (
                            <div className="bg-white p-8 text-center text-gray-500 font-medium border border-gray-200 rounded-sm">
                                No articles found for this author.
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                {newsData.map((news, idx) => (
                                    <Link href={`/news/${news.slug || news._id}`} key={idx} className="col-span-1 bg-white shadow-sm flex flex-col group cursor-pointer border border-gray-200 rounded-sm overflow-hidden">
                                        <div className="w-full aspect-[16/9] overflow-hidden relative bg-gray-100">
                                            <img src={news.image} alt={news.title} className="w-full h-full object-cover scale-105 group-hover:scale-100 transition-transform duration-500" />
                                            {news.category && !Array.isArray(news.category) && (
                                                <span className="absolute top-2 left-2 bg-[#da0000] text-white text-[10px] font-bold px-2 py-0.5 rounded shadow">
                                                    {news.category.toUpperCase()}
                                                </span>
                                            )}
                                        </div>
                                        <div className="p-4 flex-1 flex flex-col">
                                            <h3 className="text-black text-[15px] font-bold leading-[1.4] group-hover:text-[#d91f26] transition-colors line-clamp-3 mb-2">
                                                {news.title}
                                            </h3>
                                            <div className="mt-auto text-[11px] text-gray-500 font-medium uppercase tracking-wider">
                                                {new Date(news.createdAt).toLocaleDateString('hi-IN', { year: 'numeric', month: 'long', day: 'numeric' })}
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Right Sidebar */}
                    <div className="w-full lg:w-[30%]">
                        <div className="bg-white p-5 shadow-sm border border-gray-200 sticky top-4">
                            <div className="flex items-center gap-2 mb-4 border-b-[2px] border-gray-100 pb-2">
                                <div className="w-0 h-0 border-t-[10px] border-t-[#d91f26] border-l-[10px] border-l-transparent"></div>
                                <h2 className="text-[20px] font-black text-black">लेटेस्ट</h2>
                            </div>
                            <div className="flex flex-col">
                                {latestNewsData.slice(0, 15).map((news, idx) => (
                                    <Link href={`/news/${news.slug || news._id}`} key={idx} className={`flex gap-3 py-3.5 group cursor-pointer ${idx !== Math.min(latestNewsData.length, 15) - 1 ? 'border-b border-gray-100' : ''}`}>
                                        <div className="w-[110px] aspect-[16/9] flex-shrink-0 overflow-hidden rounded-[2px] bg-gray-100">
                                            <img src={news.image} alt="latest" className="w-full h-full object-cover scale-105 group-hover:scale-100 transition-transform duration-300" />
                                        </div>
                                        <div className="flex-1">
                                            <h4 className="text-[14px] font-medium leading-[1.4] text-gray-800 group-hover:text-[#d91f26] transition-colors line-clamp-3">
                                                {news.title}
                                            </h4>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
