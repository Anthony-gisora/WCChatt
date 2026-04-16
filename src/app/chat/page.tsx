
"use client";

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useAuth, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { LogOut, MessageSquare, Bell, Search, Home, User as UserIcon, Plus, Filter, X } from 'lucide-react';
import { MessageBubble } from '@/components/chat/message-bubble';
import { MessageInput } from '@/components/chat/message-input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';

export default function ChatPage() {
  const { user, isUserLoading: loading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  // Fetch real updates (messages)
  const messagesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'messages'),
      orderBy('timestamp', 'desc'),
      limit(50)
    );
  }, [firestore]);

  // Fetch real registered community members
  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'users'), 
      orderBy('updatedAt', 'desc'), 
      limit(100)
    );
  }, [firestore]);

  const { data: messagesData } = useCollection(messagesQuery);
  const { data: usersData } = useCollection(usersQuery);
  
  const messages = messagesData || [];
  const users = usersData || [];

  // Real-time filtering logic
  const filteredMessages = useMemo(() => {
    if (!searchQuery.trim()) return messages;
    const q = searchQuery.toLowerCase();
    return messages.filter(msg => 
      (msg.text?.toLowerCase().includes(q)) || 
      (msg.senderName?.toLowerCase().includes(q))
    );
  }, [messages, searchQuery]);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  if (loading || !user) return null;

  return (
    <div className="min-h-screen flex flex-col bg-background pb-20">
      {/* Header */}
      <header className="h-20 bg-background/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-50 border-b border-border/40">
        {!isSearching ? (
          <>
            <div className="flex items-center gap-3">
              <Avatar className="h-10 w-10 ring-2 ring-primary/20">
                <AvatarImage src={user.photoURL || `https://picsum.photos/seed/${user.uid}/100/100`} />
                <AvatarFallback className="bg-primary/10 text-primary font-bold">
                  {user.displayName?.[0]?.toUpperCase() || 'U'}
                </AvatarFallback>
              </Avatar>
              <div>
                <h1 className="text-xl font-extrabold font-headline text-primary tracking-tight">WCChatt</h1>
                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-widest">Feed</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button 
                variant="ghost" 
                size="icon" 
                className="rounded-full hover:bg-muted"
                onClick={() => setIsSearching(true)}
              >
                <Search className="h-5 w-5" />
              </Button>
              <Button variant="ghost" size="icon" className="rounded-full hover:bg-muted">
                <Bell className="h-5 w-5" />
              </Button>
              <Button variant="ghost" size="icon" onClick={() => auth.signOut()} className="rounded-full text-destructive hover:bg-destructive/10">
                <LogOut className="h-5 w-5" />
              </Button>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                autoFocus
                placeholder="Search updates or people..." 
                className="w-full pl-10 h-11 bg-muted/50 border-none rounded-2xl focus-visible:ring-primary/20"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <Button 
              variant="ghost" 
              size="icon" 
              className="rounded-full shrink-0"
              onClick={() => {
                setIsSearching(false);
                setSearchQuery('');
              }}
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-8">
        {/* Community Members Section */}
        {!searchQuery && (
          <section className="mb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex items-center justify-between mb-5 px-2">
              <h2 className="text-lg font-bold font-headline tracking-tight">Community Members</h2>
              <span className="bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">
                {users.length} Active
              </span>
            </div>
            <ScrollArea className="w-full whitespace-nowrap">
              <div className="flex gap-5 pb-4 px-2">
                <div className="flex flex-col items-center gap-2">
                  <div className="h-16 w-16 rounded-full border-2 border-dashed border-primary/30 flex items-center justify-center bg-primary/5 cursor-pointer hover:bg-primary/10 transition-all active:scale-95 group">
                    <Plus className="h-6 w-6 text-primary group-hover:rotate-90 transition-transform" />
                  </div>
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Invite</span>
                </div>
                
                {users.map((u) => (
                  <div key={u.id} className="flex flex-col items-center gap-2 group cursor-pointer">
                    <div className="p-0.5 rounded-full ring-2 ring-primary ring-offset-2 ring-offset-background transition-all group-hover:scale-105 group-hover:ring-accent">
                      <Avatar className="h-14 w-14 border-2 border-background">
                        <AvatarImage src={u.profilePictureUrl || `https://picsum.photos/seed/${u.id}/100/100`} />
                        <AvatarFallback className="bg-primary/10 text-primary font-bold">
                          {u.displayName?.[0]?.toUpperCase() || 'U'}
                        </AvatarFallback>
                      </Avatar>
                    </div>
                    <span className="text-[10px] font-bold truncate w-16 text-center text-foreground/80 group-hover:text-primary transition-colors">
                      {u.id === user.uid ? 'You' : (u.displayName?.split(' ')[0] || 'Member')}
                    </span>
                  </div>
                ))}
              </div>
              <ScrollBar orientation="horizontal" className="hidden" />
            </ScrollArea>
          </section>
        )}

        {/* Updates Feed Section */}
        <section className="px-2">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-black font-headline tracking-tighter">
              {searchQuery ? 'Search Results' : 'Updates'}
            </h2>
            <Button variant="outline" size="sm" className="rounded-full gap-2 h-9 px-4 border-border/60 hover:bg-primary/5 hover:text-primary transition-all">
              <Filter className="h-3.5 w-3.5" />
              <span className="text-xs font-bold uppercase tracking-wider">Latest</span>
            </Button>
          </div>

          <div className="space-y-8">
            {filteredMessages.length === 0 ? (
              <div className="py-32 text-center animate-in fade-in zoom-in-95 duration-500">
                <div className="bg-muted/30 h-24 w-24 rounded-full flex items-center justify-center mx-auto mb-8 shadow-inner">
                  <MessageSquare className="h-12 w-12 text-muted-foreground/30" />
                </div>
                <h3 className="text-xl font-bold mb-3 tracking-tight">
                  {searchQuery ? 'No matches found' : 'No updates yet'}
                </h3>
                <p className="text-sm text-muted-foreground max-w-[280px] mx-auto leading-relaxed">
                  {searchQuery 
                    ? `We couldn't find anything matching "${searchQuery}". Try a different word.` 
                    : 'Be the first to share an update with the community!'}
                </p>
                {searchQuery && (
                  <Button 
                    variant="link" 
                    className="mt-4 text-primary font-bold"
                    onClick={() => setSearchQuery('')}
                  >
                    Clear Search
                  </Button>
                )}
              </div>
            ) : (
              filteredMessages.map((msg) => (
                <div key={msg.id} className="animate-in fade-in slide-in-from-bottom-6 duration-700 fill-mode-both">
                  <MessageBubble 
                    message={msg} 
                    isOwn={msg.senderId === user.uid} 
                  />
                </div>
              ))
            )}
          </div>
        </section>
      </main>

      {/* Persistent Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 h-20 bg-background/95 border-t border-border/40 backdrop-blur-xl flex items-center justify-around z-50 px-8 pb-4">
        <Button variant="ghost" size="icon" className="rounded-full text-primary flex flex-col items-center gap-1 hover:bg-primary/5 h-12 w-12 transition-transform active:scale-90">
          <Home className="h-7 w-7" />
        </Button>
        <Button variant="ghost" size="icon" className="rounded-full text-muted-foreground flex flex-col items-center gap-1 hover:bg-muted h-12 w-12 transition-transform active:scale-90">
          <MessageSquare className="h-7 w-7" />
        </Button>
        <div className="relative -top-10 scale-110">
          <MessageInput />
        </div>
        <Button variant="ghost" size="icon" className="rounded-full text-muted-foreground flex flex-col items-center gap-1 hover:bg-muted h-12 w-12 transition-transform active:scale-90">
          <Bell className="h-7 w-7" />
        </Button>
        <Button variant="ghost" size="icon" className="rounded-full h-10 w-10 p-0 ring-2 ring-primary/20 transition-all active:scale-90 overflow-hidden">
          <Avatar className="h-full w-full">
            <AvatarImage src={user.photoURL || `https://picsum.photos/seed/${user.uid}/100/100`} />
            <AvatarFallback>{user.displayName?.[0]}</AvatarFallback>
          </Avatar>
        </Button>
      </nav>
    </div>
  );
}
