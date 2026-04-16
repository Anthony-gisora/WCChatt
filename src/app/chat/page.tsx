"use client";

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useAuth, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { LogOut, MessageSquare, Bell, Search, Home, User, Plus, Filter } from 'lucide-react';
import { MessageBubble } from '@/components/chat/message-bubble';
import { MessageInput } from '@/components/chat/message-input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';

export default function ChatPage() {
  const { user, isUserLoading: loading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);

  const messagesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'messages'),
      orderBy('timestamp', 'desc'),
      limit(50)
    );
  }, [firestore]);

  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'users'), limit(10));
  }, [firestore]);

  const { data: messagesData } = useCollection(messagesQuery);
  const { data: usersData } = useCollection(usersQuery);
  
  const messages = messagesData ? [...messagesData].reverse() : [];

  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  if (loading || !user) return null;

  return (
    <div className="min-h-screen flex flex-col bg-background pb-20">
      {/* Header */}
      <header className="h-14 bg-background px-4 flex items-center justify-between sticky top-0 z-30 border-none">
        <h1 className="text-xl font-bold font-headline text-foreground">WCChatt</h1>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="rounded-full">
            <Search className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" className="rounded-full">
            <Bell className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => auth.signOut()} className="rounded-full text-destructive">
            <LogOut className="h-5 w-5" />
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4">
        {/* Comm Members (Moments style) */}
        <section className="py-4">
          <h2 className="text-lg font-bold mb-4">Comm Members</h2>
          <ScrollArea className="w-full whitespace-nowrap">
            <div className="flex gap-4 pb-4">
              <div className="flex flex-col items-center gap-2">
                <div className="h-16 w-16 rounded-full border-2 border-primary/20 flex items-center justify-center bg-primary/5 cursor-pointer hover:bg-primary/10 transition-colors">
                  <Plus className="h-6 w-6 text-primary" />
                </div>
                <span className="text-xs text-muted-foreground">Add</span>
              </div>
              
              {usersData?.map((u) => (
                <div key={u.id} className="flex flex-col items-center gap-2">
                  <div className="p-0.5 rounded-full border-2 border-primary ring-2 ring-background">
                    <Avatar className="h-14 w-14 border-2 border-background">
                      <AvatarImage src={`https://picsum.photos/seed/${u.id}/100/100`} />
                      <AvatarFallback>{u.displayName?.[0] || 'U'}</AvatarFallback>
                    </Avatar>
                  </div>
                  <span className="text-xs font-medium truncate w-16 text-center">{u.displayName?.split(' ')[0] || 'Member'}</span>
                </div>
              ))}
              
              {/* Fallback members for UI demo if collection is empty */}
              {(!usersData || usersData.length === 0) && [1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex flex-col items-center gap-2">
                  <div className="p-0.5 rounded-full border-2 border-primary ring-2 ring-background">
                    <Avatar className="h-14 w-14 border-2 border-background">
                      <AvatarImage src={`https://picsum.photos/seed/member-${i}/100/100`} />
                      <AvatarFallback>M</AvatarFallback>
                    </Avatar>
                  </div>
                  <span className="text-xs font-medium truncate w-16 text-center">Member {i}</span>
                </div>
              ))}
            </div>
            <ScrollBar orientation="horizontal" className="hidden" />
          </ScrollArea>
        </section>

        {/* Updates (Latest blogs style) */}
        <section className="mt-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold">Updates</h2>
            <Button variant="ghost" size="icon" className="text-primary">
              <Filter className="h-5 w-5" />
            </Button>
          </div>

          <div className="space-y-6">
            {messages.length === 0 ? (
              <div className="py-20 text-center opacity-50">
                <MessageSquare className="h-12 w-12 mx-auto mb-4" />
                <p>No updates yet. Start the conversation!</p>
              </div>
            ) : (
              [...messages].reverse().map((msg) => (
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

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 h-16 bg-background border-t flex items-center justify-around z-40 px-4">
        <Button variant="ghost" size="icon" className="rounded-full text-primary">
          <Home className="h-6 w-6" />
        </Button>
        <Button variant="ghost" size="icon" className="rounded-full text-muted-foreground">
          <MessageSquare className="h-6 w-6" />
        </Button>
        <div className="relative -top-6">
          <MessageInput />
        </div>
        <Button variant="ghost" size="icon" className="rounded-full text-muted-foreground">
          <Bell className="h-6 w-6" />
        </Button>
        <Button variant="ghost" size="icon" className="rounded-full text-muted-foreground">
          <User className="h-6 w-6" />
        </Button>
      </nav>
    </div>
  );
}
