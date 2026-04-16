
"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useAuth, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { LogOut, MessageSquare, Bell, Search, Home, User as UserIcon, Plus, Filter } from 'lucide-react';
import { MessageBubble } from '@/components/chat/message-bubble';
import { MessageInput } from '@/components/chat/message-input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';

export default function ChatPage() {
  const { user, isUserLoading: loading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const router = useRouter();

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

  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  if (loading || !user) return null;

  return (
    <div className="min-h-screen flex flex-col bg-background pb-20">
      {/* Header */}
      <header className="h-16 bg-background px-6 flex items-center justify-between sticky top-0 z-30 border-b border-border/40 backdrop-blur-md bg-background/80">
        <h1 className="text-2xl font-extrabold font-headline text-primary tracking-tight">WCChatt</h1>
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="rounded-full hover:bg-muted">
            <Search className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" className="rounded-full hover:bg-muted">
            <Bell className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => auth.signOut()} className="rounded-full text-destructive hover:bg-destructive/10">
            <LogOut className="h-5 w-5" />
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-6">
        {/* Community Members Section */}
        <section className="mb-8">
          <div className="flex items-center justify-between mb-4 px-2">
            <h2 className="text-lg font-bold font-headline">Community Members</h2>
            <span className="text-xs font-semibold text-muted-foreground">{users.length} registered</span>
          </div>
          <ScrollArea className="w-full whitespace-nowrap">
            <div className="flex gap-5 pb-4 px-2">
              {/* Invite/Add Button */}
              <div className="flex flex-col items-center gap-2">
                <div className="h-16 w-16 rounded-full border-2 border-dashed border-primary/30 flex items-center justify-center bg-primary/5 cursor-pointer hover:bg-primary/10 transition-all active:scale-95 group">
                  <Plus className="h-6 w-6 text-primary group-hover:rotate-90 transition-transform" />
                </div>
                <span className="text-[10px] font-medium text-muted-foreground">Invite</span>
              </div>
              
              {/* Registered Members */}
              {users.map((u) => (
                <div key={u.id} className="flex flex-col items-center gap-2 group cursor-pointer">
                  <div className="p-0.5 rounded-full ring-2 ring-primary ring-offset-2 ring-offset-background transition-all group-hover:scale-105">
                    <Avatar className="h-14 w-14 border-2 border-background">
                      <AvatarImage src={u.profilePictureUrl || `https://picsum.photos/seed/${u.id}/100/100`} />
                      <AvatarFallback className="bg-primary/10 text-primary font-bold">
                        {u.displayName?.[0]?.toUpperCase() || 'U'}
                      </AvatarFallback>
                    </Avatar>
                  </div>
                  <span className="text-[10px] font-semibold truncate w-16 text-center text-foreground/80">
                    {u.id === user.uid ? 'You' : (u.displayName?.split(' ')[0] || 'Member')}
                  </span>
                </div>
              ))}
              
              {users.length === 0 && (
                <div className="flex items-center gap-3 px-4 py-2 bg-muted/20 rounded-2xl border border-dashed border-muted">
                  <span className="text-xs text-muted-foreground">No other members yet</span>
                </div>
              )}
            </div>
            <ScrollBar orientation="horizontal" className="hidden" />
          </ScrollArea>
        </section>

        {/* Updates Feed Section */}
        <section className="px-2">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold font-headline">Updates</h2>
            <Button variant="outline" size="sm" className="rounded-full gap-2 h-8 px-3 border-border/60">
              <Filter className="h-3 w-3" />
              <span className="text-xs">Latest</span>
            </Button>
          </div>

          <div className="space-y-6">
            {messages.length === 0 ? (
              <div className="py-24 text-center">
                <div className="bg-muted/30 h-20 w-20 rounded-full flex items-center justify-center mx-auto mb-6">
                  <MessageSquare className="h-10 w-10 text-muted-foreground/40" />
                </div>
                <h3 className="text-lg font-semibold mb-2">No updates yet</h3>
                <p className="text-sm text-muted-foreground max-w-[250px] mx-auto leading-relaxed">
                  Be the first to share an update with the community!
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <MessageBubble 
                  key={msg.id} 
                  message={msg} 
                  isOwn={msg.senderId === user.uid} 
                />
              ))
            )}
          </div>
        </section>
      </main>

      {/* Persistent Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 h-20 bg-background/95 border-t border-border/40 backdrop-blur-lg flex items-center justify-around z-40 px-6 pb-4">
        <Button variant="ghost" size="icon" className="rounded-full text-primary flex flex-col items-center gap-1 hover:bg-primary/5 h-12 w-12">
          <Home className="h-6 w-6" />
        </Button>
        <Button variant="ghost" size="icon" className="rounded-full text-muted-foreground flex flex-col items-center gap-1 hover:bg-muted h-12 w-12">
          <MessageSquare className="h-6 w-6" />
        </Button>
        <div className="relative -top-8">
          <MessageInput />
        </div>
        <Button variant="ghost" size="icon" className="rounded-full text-muted-foreground flex flex-col items-center gap-1 hover:bg-muted h-12 w-12">
          <Bell className="h-6 w-6" />
        </Button>
        <Button variant="ghost" size="icon" className="rounded-full text-muted-foreground flex flex-col items-center gap-1 hover:bg-muted h-12 w-12">
          <UserIcon className="h-6 w-6" />
        </Button>
      </nav>
    </div>
  );
}
