using UnityEngine;

namespace Game
{
    // What an entity looks like. Views are pooled per kind by EntityViews.
    public abstract class EntityView
    {
        public Entity Entity { get; private set; }
        protected readonly MatchContext Match;
        protected readonly Transform Root;

        protected EntityView(MatchContext match, string name)
        {
            Match = match;
            Root = new GameObject(name).transform;
            Root.SetParent(match.EntityRoot, false);
        }

        public void Bind(Entity entity)
        {
            Entity = entity;
            Root.gameObject.SetActive(true);
            OnBind();
            Tick(0f);
        }

        public void Unbind()
        {
            OnUnbind();
            Root.gameObject.SetActive(false);
            Entity = null;
        }

        protected abstract void OnBind();
        protected abstract void OnUnbind();
        public abstract void Tick(float dt);

        // After the animators have written their poses.
        public virtual void LateTick(float dt) { }

        // Roughly the middle of the thing, for damage numbers and beams.
        public virtual Vector3 Centre => Entity.Position + Vector3.up;
        public virtual float Height => 1.8f;
        public virtual void Hit(bool crit) { }
    }
}
