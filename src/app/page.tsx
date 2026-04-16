
"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/auth-context';
import { AuthForm } from '@/components/auth/auth-form';
import { MessageSquare, Image as ImageIcon, ShieldCheck } from 'lucide-react';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Image from 'next/image';

export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [isLogin, setIsLogin] = useState(true);

  useEffect(() => {
    if (!loading && user) {
      router.push('/chat');
    }
  }, [user, loading, router]);

  if (loading || user) return null;

  const logo = PlaceHolderImages.find(img => img.id === 'app-logo');

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      {/* Hero Section */}
      <div className="flex-1 flex flex-col justify-center items-center p-8 bg-primary/5 text-center lg:text-left lg:items-start lg:pl-24">
        <div className="mb-8 flex items-center gap-3">
          <div className="p-3 bg-primary rounded-2xl shadow-lg shadow-primary/20">
            <MessageSquare className="h-8 w-8 text-primary-foreground" />
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-primary font-headline">WCChatt</h1>
        </div>
        
        <h2 className="text-5xl lg:text-6xl font-extrabold mb-6 font-headline leading-tight text-foreground">
          Clearer communication,<br/>
          <span className="text-accent">anywhere you are.</span>
        </h2>
        
        <p className="text-xl text-muted-foreground mb-12 max-w-lg leading-relaxed">
          Simple, modern, and real-time. Share your thoughts and photos securely with our daily upload-aware chat experience.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-xl">
          <div className="flex items-start gap-4">
            <div className="p-2 bg-accent/20 rounded-lg">
              <ImageIcon className="h-6 w-6 text-accent" />
            </div>
            <div>
              <h3 className="font-semibold">Image Sharing</h3>
              <p className="text-sm text-muted-foreground">Up to 5 secure uploads daily per user.</p>
            </div>
          </div>
          <div className="flex items-start gap-4">
            <div className="p-2 bg-primary/20 rounded-lg">
              <ShieldCheck className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Secure Profiles</h3>
              <p className="text-sm text-muted-foreground">Privacy-focused data management.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Auth Form Section */}
      <div className="w-full lg:w-[500px] flex items-center justify-center p-8 bg-card shadow-2xl z-10">
        <div className="w-full max-w-md">
          <div className="mb-8 text-center">
            <h2 className="text-2xl font-bold font-headline mb-2">
              {isLogin ? 'Welcome Back' : 'Create an Account'}
            </h2>
            <p className="text-muted-foreground">
              {isLogin ? 'Sign in to your account' : 'Start chatting for free today'}
            </p>
          </div>
          
          <AuthForm isLogin={isLogin} />
          
          <div className="mt-8 text-center">
            <button 
              onClick={() => setIsLogin(!isLogin)}
              className="text-primary hover:underline font-medium"
            >
              {isLogin ? "Don't have an account? Sign up" : 'Already have an account? Log in'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
